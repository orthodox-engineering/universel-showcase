package org.orthodox.universel.showcase.worker;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.FileDescriptor;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The worker process (design D3, D4). It reads one JSON request per line on its standard input,
 * {@code {"id": "...", "script": "...", "binding": "..."}}, runs it with an {@link Evaluator}, and writes the
 * response, with the request's id, as one JSON line on its standard output. It first writes {@code {"ready": true}}
 * once Universel is loaded and warmed up.
 * <p>
 * Scripts cannot disturb the protocol: the worker keeps the real standard input and output to itself, gives scripts
 * an empty standard input, and captures what they print.
 */
public final class Worker {
    /** Scripts run on start, so that Universel's classes are loaded (and its logging done) before any request. */
    private static final String[] WARM_UP = {
            "1 + 2 * 3",
            "var xs = [3, 1, 2]; xs.sortBy(x -> x)\\#[]",
            "{'a': 1}.a + 'b'.toUpperCase().length()",
            "(select x from [1, 2] as $x where $x > 1)\\#[]",
    };

    private Worker() {}

    public static void main(final String[] args) throws IOException {
        final PrintStream protocol = new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8);
        final BufferedReader requests = new BufferedReader(
                new InputStreamReader(new FileInputStream(FileDescriptor.in), StandardCharsets.UTF_8));
        final PrintStream discard = new PrintStream(OutputStream.nullOutputStream(), true, StandardCharsets.UTF_8);
        System.setOut(discard);
        System.setErr(discard);
        System.setIn(new ByteArrayInputStream(new byte[0]));

        final ObjectMapper json = new ObjectMapper();
        final Evaluator evaluator = new Evaluator();
        for (String script : WARM_UP) evaluator.evaluate(script, null);
        protocol.println(json.writeValueAsString(Map.of("ready", true)));

        String line;
        while ((line = requests.readLine()) != null) {
            if (line.isBlank()) continue;
            Map<String, Object> response;
            String id = null;
            try {
                final JsonNode request = json.readTree(line);
                id = request.path("id").asText(null);
                response = evaluator.evaluate(request.path("script").asText(""), request.path("binding").asText(null));
            } catch (Throwable t) {                               // a bad request, or the worker's own failure
                response = new LinkedHashMap<>();
                response.put("status", "internal-error");
                response.put("error", Evaluator.error(t, "worker"));
            }
            final Map<String, Object> out = new LinkedHashMap<>();
            out.put("id", id);
            out.putAll(response);
            String text;
            try {
                text = json.writeValueAsString(out);
            } catch (Throwable t) {                               // a value Jackson cannot write
                final Map<String, Object> failure = new LinkedHashMap<>();
                failure.put("id", id);
                failure.put("status", "internal-error");
                failure.put("error", Evaluator.error(t, "worker"));
                text = json.writeValueAsString(failure);
            }
            protocol.println(text);
        }
    }
}
