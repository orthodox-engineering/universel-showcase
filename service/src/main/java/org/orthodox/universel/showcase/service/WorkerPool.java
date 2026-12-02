package org.orthodox.universel.showcase.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * The workers that run scripts (design D3, D4): a fixed number, started when the service is ready. Each request
 * takes a free worker, and gives it back when it has answered. A worker that runs past the time limit, or ends, is
 * killed and replaced by a new one, started in the background.
 */
@Component
public class WorkerPool implements DisposableBean {
    private static final Logger LOG = LoggerFactory.getLogger(WorkerPool.class);
    /** How long a request waits for a free worker, beyond its own time limit. */
    private static final long WAIT_FOR_WORKER_MS = 30_000;

    private final ShowcaseProperties properties;
    private final BlockingQueue<WorkerProcess> free = new LinkedBlockingQueue<>();
    private final Set<WorkerProcess> all = ConcurrentHashMap.newKeySet();
    private final ExecutorService starter = Executors.newSingleThreadExecutor(r -> {
        final Thread thread = new Thread(r, "worker-starter");
        thread.setDaemon(true);
        return thread;
    });
    private volatile boolean closed;

    public WorkerPool(final ShowcaseProperties properties) {
        this.properties = properties;
    }

    /** What happened to a request. */
    public sealed interface Outcome {
        /** The worker's answer, a JSON line. */
        record Answered(String json) implements Outcome {}
        /** The script ran past its time limit; its worker was stopped. */
        record TimedOut(long timeoutMs) implements Outcome {}
        /** No worker could run it (none free in time, or the worker failed). */
        record Failed(String reason) implements Outcome {}
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        for (int i = 0; i < properties.workers(); i++) replace();
    }

    /** Runs a request line on a free worker, within the time limit. */
    public Outcome run(final String requestLine, final long timeoutMs) throws InterruptedException {
        final WorkerProcess worker = free.poll(WAIT_FOR_WORKER_MS, TimeUnit.MILLISECONDS);
        if (worker == null) return new Outcome.Failed("no worker was free in " + WAIT_FOR_WORKER_MS / 1000 + "s");
        boolean keep = false;
        try {
            final String answer = worker.request(requestLine, timeoutMs);
            keep = true;
            return new Outcome.Answered(answer);
        } catch (TimeoutException e) {
            LOG.info("worker {} ran past {}ms: stopping it", worker.number(), timeoutMs);
            return new Outcome.TimedOut(timeoutMs);
        } catch (java.io.IOException e) {
            LOG.warn("worker {} failed: {}", worker.number(), e.getMessage());
            return new Outcome.Failed("the worker running the script ended: " + e.getMessage());
        } finally {
            if (keep && worker.isAlive() && !closed) {
                free.add(worker);
            } else {
                retire(worker);
                replace();
            }
        }
    }

    /** How many workers are running. */
    public int size() {
        return all.size();
    }

    private void retire(final WorkerProcess worker) {
        all.remove(worker);
        worker.kill();
    }

    /** Starts a new worker in the background and makes it free when it is ready. */
    private void replace() {
        if (closed) return;
        starter.execute(() -> {
            for (int attempt = 1; !closed; attempt++) {
                try {
                    final WorkerProcess worker = WorkerProcess.start(properties);
                    all.add(worker);
                    if (closed) {
                        retire(worker);
                    } else {
                        free.add(worker);
                    }
                    return;
                } catch (Exception e) {
                    LOG.error("could not start a worker (attempt {}): {}", attempt, e.getMessage());
                    try {
                        Thread.sleep(Math.min(30_000, 1_000L * attempt));
                    } catch (InterruptedException interrupted) {
                        Thread.currentThread().interrupt();
                        return;
                    }
                }
            }
        });
    }

    @Override
    public void destroy() {
        closed = true;
        starter.shutdownNow();
        all.forEach(WorkerProcess::kill);
        all.clear();
        free.clear();
    }
}
