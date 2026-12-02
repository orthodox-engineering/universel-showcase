package org.orthodox.universel.showcase.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * One worker JVM (design D4): the worker module's {@code Worker}, spoken to in JSON lines. A thread reads its
 * standard output into a queue, so the service can wait for an answer for as long as the time limit and no longer.
 * A worker that runs past the limit is killed ({@link #kill()}); the pool starts another.
 */
final class WorkerProcess {
    private static final Logger LOG = LoggerFactory.getLogger(WorkerProcess.class);
    private static final AtomicInteger NUMBERS = new AtomicInteger();
    /** Put on the queue when the worker's output ends. */
    private static final String ENDED = "\u0000ended";

    private final int number = NUMBERS.incrementAndGet();
    private final Process process;
    private final Writer requests;
    private final BlockingQueue<String> lines = new LinkedBlockingQueue<>();

    private WorkerProcess(final Process process) {
        this.process = process;
        this.requests = new OutputStreamWriter(process.getOutputStream(), StandardCharsets.UTF_8);
        final Thread reader = new Thread(this::readLines, "worker-" + number + "-out");
        reader.setDaemon(true);
        reader.start();
        final Thread errors = new Thread(this::logErrors, "worker-" + number + "-err");
        errors.setDaemon(true);
        errors.start();
    }

    /** Starts a worker and waits until it says it is ready. */
    static WorkerProcess start(final ShowcaseProperties properties) throws IOException, TimeoutException {
        final List<String> command = new ArrayList<>();
        command.add(properties.workerJava() == null || properties.workerJava().isBlank()
                ? ProcessHandle.current().info().command().orElse("java") : properties.workerJava());
        command.addAll(properties.workerJvmOptions());
        command.add("-cp");
        command.add(properties.workerClasspath());
        command.add("org.orthodox.universel.showcase.worker.Worker");
        final WorkerProcess worker = new WorkerProcess(new ProcessBuilder(command).start());
        try {
            final String ready = worker.lines.poll(properties.workerStartMs(), TimeUnit.MILLISECONDS);
            if (ready == null || !ready.contains("\"ready\"")) {
                worker.kill();
                if (ready == null) throw new TimeoutException("worker " + worker.number + " did not start in " + properties.workerStartMs() + "ms");
                throw new IOException("worker " + worker.number + " failed to start" + (ENDED.equals(ready) ? "" : ": " + ready));
            }
        } catch (InterruptedException e) {
            worker.kill();
            Thread.currentThread().interrupt();
            throw new IOException("interrupted starting a worker", e);
        }
        LOG.info("worker {} started (pid {})", worker.number, worker.process.pid());
        return worker;
    }

    /**
     * Sends a request line and waits for the answer.
     *
     * @return the worker's answer line
     * @throws TimeoutException when there is no answer within the time (the worker is then still running the script:
     *                          the caller kills it)
     * @throws IOException      when the worker has ended
     */
    String request(final String requestLine, final long timeoutMs) throws IOException, TimeoutException, InterruptedException {
        lines.clear();
        requests.write(requestLine);
        requests.write('\n');
        requests.flush();
        final String answer = lines.poll(timeoutMs, TimeUnit.MILLISECONDS);
        if (answer == null) throw new TimeoutException("no answer in " + timeoutMs + "ms");
        if (ENDED.equals(answer)) throw new IOException("worker " + number + " ended (exit status " + exitStatus() + ")");
        return answer;
    }

    boolean isAlive() {
        return process.isAlive();
    }

    /** Stops the worker at once, with whatever it is running. */
    void kill() {
        process.descendants().forEach(ProcessHandle::destroyForcibly);   // programs a script ran (sh, run)
        process.destroyForcibly();
        LOG.info("worker {} stopped", number);
    }

    int number() {
        return number;
    }

    private String exitStatus() {
        try {
            return process.waitFor(1, TimeUnit.SECONDS) ? String.valueOf(process.exitValue()) : "still running";
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "unknown";
        }
    }

    private void readLines() {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) lines.add(line);
        } catch (IOException ignored) {
            // the worker has gone
        } finally {
            lines.add(ENDED);
        }
    }

    private void logErrors() {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getErrorStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) LOG.warn("worker {}: {}", number, line);
        } catch (IOException ignored) {
            // the worker has gone
        }
    }
}
