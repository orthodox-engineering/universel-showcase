package org.orthodox.universel.showcase.service;

import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * The showcase's API (docs/design.md): {@code /api/info}, {@code /api/catalogue} and {@code /api/evaluate}.
 */
@RestController
@RequestMapping("/api")
public class ShowcaseApi {
    private final ShowcaseProperties properties;
    private final WorkerPool workers;
    private final ObjectMapper json;
    private final byte[] catalogue;
    private final JsonNode universel;

    public ShowcaseApi(final ShowcaseProperties properties, final WorkerPool workers, final ObjectMapper json) throws IOException {
        this.properties = properties;
        this.workers = workers;
        this.json = json;
        final ClassPathResource resource = new ClassPathResource("catalogue.json");
        if (resource.exists()) {
            try (InputStream in = resource.getInputStream()) {
                this.catalogue = in.readAllBytes();
            }
            this.universel = json.readTree(catalogue).path("universel");
        } else {                                                  // built without a Universel checkout's docs
            this.catalogue = "{\"universel\":null,\"groups\":[]}".getBytes();
            this.universel = null;
        }
    }

    /** A request to run a script: its binding (a Universel map expression) and time limit are optional. */
    public record EvaluateRequest(String script, String binding, Long timeoutMs) {}

    @GetMapping("/info")
    public Map<String, Object> info() {
        final Map<String, Object> info = new LinkedHashMap<>();
        info.put("showcase", getClass().getPackage().getImplementationVersion());
        info.put("universel", universel);
        info.put("workers", workers.size());
        info.put("timeoutMs", properties.timeoutMs());
        info.put("maxTimeoutMs", properties.maxTimeoutMs());
        return info;
    }

    @GetMapping(value = "/catalogue", produces = MediaType.APPLICATION_JSON_VALUE)
    public byte[] catalogue() {
        return catalogue;
    }

    @PostMapping(value = "/evaluate", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<String> evaluate(@RequestBody final EvaluateRequest request) throws InterruptedException {
        final String script = request.script() == null ? "" : request.script();
        final String binding = request.binding() == null ? "" : request.binding();
        if (script.length() > properties.maxScriptLength() || binding.length() > properties.maxScriptLength()) {
            return answer(HttpStatus.PAYLOAD_TOO_LARGE, Map.of("status", "rejected",
                    "message", "Scripts and bindings are limited to " + properties.maxScriptLength() + " characters"));
        }
        final long timeoutMs = request.timeoutMs() == null || request.timeoutMs() <= 0 ? properties.timeoutMs()
                : Math.min(request.timeoutMs(), properties.maxTimeoutMs());

        final Map<String, Object> workerRequest = new LinkedHashMap<>();
        workerRequest.put("id", UUID.randomUUID().toString());
        workerRequest.put("script", script);
        workerRequest.put("binding", binding);
        return switch (workers.run(json.writeValueAsString(workerRequest), timeoutMs)) {
            case WorkerPool.Outcome.Answered answered -> ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(answered.json());
            case WorkerPool.Outcome.TimedOut timedOut -> answer(HttpStatus.OK, Map.of("status", "timeout",
                    "timeoutMs", timedOut.timeoutMs(),
                    "message", "The script was still running after " + timedOut.timeoutMs() + "ms, so it was stopped"));
            case WorkerPool.Outcome.Failed failed -> answer(HttpStatus.SERVICE_UNAVAILABLE, Map.of("status", "internal-error",
                    "message", failed.reason()));
        };
    }

    private ResponseEntity<String> answer(final HttpStatus status, final Map<String, Object> body) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsString(body));
    }
}
