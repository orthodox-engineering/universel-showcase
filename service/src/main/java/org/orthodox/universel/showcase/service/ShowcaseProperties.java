package org.orthodox.universel.showcase.service;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * The showcase's settings ({@code showcase.*}, or {@code SHOWCASE_*} in the environment).
 *
 * @param workers          how many workers run scripts at once
 * @param timeoutMs        how long a script may run when the request does not say
 * @param maxTimeoutMs     the longest a request may ask for
 * @param maxScriptLength  the longest script or binding accepted, in characters
 * @param workerJava       the java command that runs workers (the service's own java when blank)
 * @param workerClasspath  the workers' classpath: the worker module's {@code target/worker/lib/*}
 * @param workerJvmOptions the workers' JVM options
 * @param workerStartMs    how long a worker may take to start
 */
@ConfigurationProperties("showcase")
public record ShowcaseProperties(int workers, long timeoutMs, long maxTimeoutMs, int maxScriptLength,
                                 String workerJava, String workerClasspath, List<String> workerJvmOptions,
                                 long workerStartMs) {
    public ShowcaseProperties {
        if (workers < 1) workers = 2;
        if (timeoutMs <= 0) timeoutMs = 5_000;
        if (maxTimeoutMs < timeoutMs) maxTimeoutMs = Math.max(timeoutMs, 60_000);
        if (maxScriptLength <= 0) maxScriptLength = 200_000;
        if (workerJvmOptions == null) workerJvmOptions = List.of();
        if (workerStartMs <= 0) workerStartMs = 60_000;
    }
}
