package org.orthodox.universel.showcase.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The API, with real workers (the worker module's target/worker/lib). */
@SpringBootTest(properties = {"showcase.workers=2", "showcase.timeout-ms=3000"})
@AutoConfigureMockMvc
class ShowcaseApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired WorkerPool pool;

    @BeforeEach
    void workersStarted() throws InterruptedException {
        for (int i = 0; i < 600 && pool.size() < 2; i++) Thread.sleep(100);
        assertEquals(2, pool.size(), "workers did not start");
    }

    private JsonNode evaluate(final Map<String, Object> request) throws Exception {
        final String body = mvc.perform(post("/api/evaluate").contentType(MediaType.APPLICATION_JSON)
                                                             .content(json.writeValueAsString(request)))
                               .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    @Test
    void runsAScriptWithItsBinding() throws Exception {
        final JsonNode response = evaluate(Map.of("script", "[v, v * 2]", "binding", "{'v': 5}"));
        assertEquals("ok", response.path("status").asString());
        assertEquals("[5, 10]", response.path("value").path("text").asString());
        assertEquals("list", response.path("value").path("kind").asString());
    }

    @Test
    void anyValueCanBeTheBinding() throws Exception {
        final JsonNode response = evaluate(Map.of("script", "size() * 2", "binding", "[10, 20, 30]"));
        assertEquals("6", response.path("value").path("text").asString());
        assertEquals("ArrayList", response.path("bindingType").asString());
    }

    @Test
    void theApiIsNeverCached() throws Exception {
        assertEquals("no-store", mvc.perform(get("/api/info")).andReturn().getResponse().getHeader("Cache-Control"));
    }

    @Test
    void compilationErrorsHaveTheirPlace() throws Exception {
        final JsonNode response = evaluate(Map.of("script", "1 +\n  nosuchthing"));
        assertEquals("compile-error", response.path("status").asString());
        assertTrue(response.path("messages").get(0).path("line").asInt() > 0);
    }

    @Test
    void aScriptThatRunsForeverIsStoppedAndItsWorkerReplaced() throws Exception {
        final long start = System.currentTimeMillis();
        final JsonNode response = evaluate(Map.of("script", "while (true) {}", "timeoutMs", 1000));
        assertEquals("timeout", response.path("status").asString());
        assertTrue(System.currentTimeMillis() - start < 10_000);

        workersStarted();
        assertEquals("ok", evaluate(Map.of("script", "1 + 1")).path("status").asString());
    }

    @Test
    void catalogueAndInfo() throws Exception {
        final JsonNode catalogue = json.readTree(mvc.perform(get("/api/catalogue")).andExpect(status().isOk())
                                                    .andReturn().getResponse().getContentAsString());
        assertTrue(catalogue.path("groups").isArray());
        final JsonNode info = json.readTree(mvc.perform(get("/api/info")).andExpect(status().isOk())
                                               .andReturn().getResponse().getContentAsString());
        assertEquals(3000, info.path("timeoutMs").asInt());
    }

    @Test
    void scriptsTooLongAreRejected() throws Exception {
        mvc.perform(post("/api/evaluate").contentType(MediaType.APPLICATION_JSON)
                                         .content(json.writeValueAsString(Map.of("script", "1".repeat(300_000)))))
           .andExpect(status().isPayloadTooLarge());
    }
}
