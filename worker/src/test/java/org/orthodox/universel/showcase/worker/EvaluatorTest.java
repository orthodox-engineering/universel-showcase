package org.orthodox.universel.showcase.worker;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SuppressWarnings("unchecked")
class EvaluatorTest {
    private final Evaluator evaluator = new Evaluator();

    private Map<String, Object> ok(final String script) {
        return ok(script, null);
    }

    private Map<String, Object> ok(final String script, final String binding) {
        final Map<String, Object> response = evaluator.evaluate(script, binding);
        assertEquals("ok", response.get("status"), () -> "not ok: " + response);
        return response;
    }

    private static Map<String, Object> value(final Map<String, Object> response) {
        return (Map<String, Object>) response.get("value");
    }

    private static List<Map<String, Object>> list(final Map<String, Object> node, final String key) {
        return (List<Map<String, Object>>) node.get(key);
    }

    @Test
    void scalarsWithTheirStaticAndRuntimeTypes() {
        final Map<String, Object> response = ok("1 + 2 * 3");
        assertEquals("int", response.get("staticType"));
        assertEquals(Map.of("kind", "scalar", "type", "Integer", "text", "7"), value(response));
        assertNotNull(response.get("compileMs"));
        assertNotNull(response.get("runMs"));
    }

    @Test
    void stringsAndNull() {
        assertEquals("string", value(ok("'abc'.toUpperCase()")).get("kind"));
        assertEquals("ABC", value(ok("'abc'.toUpperCase()")).get("text"));
        assertEquals("null", value(ok("String nothing = null\nnothing")).get("kind"));
    }

    @Test
    void listsWithTheirItems() {
        final Map<String, Object> response = ok("[10, 20, 30]");
        assertEquals("List<Integer>", response.get("staticType"));
        final Map<String, Object> list = value(response);
        assertEquals("list", list.get("kind"));
        assertEquals(3, list.get("size"));
        assertEquals("[10, 20, 30]", list.get("text"));
        assertEquals("20", list(list, "items").get(1).get("text"));
    }

    @Test
    void setsAndArrays() {
        assertEquals("set", value(ok("{'a', 'b', 'a'}")).get("kind"));
        assertEquals(2, value(ok("{'a', 'b', 'a'}")).get("size"));
        final Map<String, Object> array = value(ok("int[] a = {1, 2}\na"));
        assertEquals("array", array.get("kind"));
        assertEquals("int[]", array.get("type"));
        assertEquals("[1, 2]", array.get("text"));
    }

    @Test
    void mapsWithTheirEntries() {
        final Map<String, Object> map = value(ok("{'tea': 2, 'cake': [3, 4]}"));
        assertEquals("map", map.get("kind"));
        assertEquals("{tea=2, cake=[3, 4]}", map.get("text"));
        final List<Map<String, Object>> entries = list(map, "entries");
        assertEquals("tea", ((Map<String, Object>) entries.get(0).get("key")).get("text"));
        assertEquals("list", ((Map<String, Object>) entries.get(1).get("value")).get("kind"));
    }

    @Test
    void selectGivesAListOfMaps() {
        final Map<String, Object> rows = value(ok("""
                var pay = [{'d': 'it', 'p': 100}, {'d': 'hr', 'p': 80}, {'d': 'it', 'p': 50}]
                (select d, sum(p) as total from pay group by d order by d)\\#[]"""));
        assertEquals("list", rows.get("kind"));
        assertEquals("map", list(rows, "items").get(0).get("kind"));
    }

    @Test
    void cyclesAreNotFollowed() {
        final Map<String, Object> list = value(ok("var xs = []\nxs.add(xs)\nxs"));
        assertEquals("cycle", list(list, "items").get(0).get("kind"));
    }

    @Test
    void longCollectionsAreCut() {
        final Map<String, Object> list = value(ok("(1..5000)\\#[]"));
        assertEquals(ValueTree.MAX_ITEMS, list(list, "items").size());
        assertEquals(true, list.get("truncated"));
        assertEquals(5000, list.get("size"));
    }

    @Test
    void whatTheScriptPrints() {
        final Map<String, Object> response = ok("println('n', 2)\nprintln([1, 2])\n'done'");
        assertEquals("n 2\n[1,2]\n", response.get("printed"));
    }

    @Test
    void bindingsAreMapExpressions() {
        final Map<String, Object> response = ok("v * 2 + names.size()", "{'v': 5, 'names': ['Ann', 'Cy']}");
        assertEquals("12", value(response).get("text"));
    }

    @Test
    void anyValueCanBeBound() {
        assertEquals("3", value(ok("size()", "[10, 20, 30]")).get("text"), "a list's methods are names");
        assertEquals("ABC", value(ok("toUpperCase()", "'abc'")).get("text"), "a string's");
        assertEquals("42", value(ok("intValue() * 2", "21")).get("text"), "a number's");
        assertEquals("2", value(ok("size()", "{'a', 'b', 'a'}")).get("text"), "a set's");
        assertEquals("ArrayList", evaluator.evaluate("size()", "[1]").get("bindingType"));
    }

    @Test
    void aBindingOfNullIsNoBinding() {
        final Map<String, Object> response = ok("1 + 1", "null");
        assertEquals("null", response.get("bindingType"));
    }

    @Test
    void aBindingThatFails() {
        final Map<String, Object> response = evaluator.evaluate("1", "[1, 2][5]");
        assertEquals("binding-error", response.get("status"));
        assertEquals("binding", ((Map<String, Object>) response.get("error")).get("source"));
    }

    @Test
    void aBindingThatDoesNotCompile() {
        final Map<String, Object> response = evaluator.evaluate("1", "{'v': }");
        assertEquals("binding-error", response.get("status"));
        assertEquals("binding", list(response, "messages").get(0).get("source"));
    }

    @Test
    void syntaxErrorsHaveTheirLineAndColumn() {
        final Map<String, Object> response = evaluator.evaluate("var a = 1\na +", null);
        assertEquals("compile-error", response.get("status"));
        final Map<String, Object> message = list(response, "messages").get(0);
        assertEquals("error", message.get("severity"));
        assertEquals(2, message.get("line"));
        assertTrue((Integer) message.get("column") > 0, message.toString());
    }

    @Test
    void semanticErrorsHaveTheSpanOfTheirNode() {
        final Map<String, Object> response = evaluator.evaluate("var a = 1\n  nosuchthing + a", null);
        assertEquals("compile-error", response.get("status"));
        final Map<String, Object> message = list(response, "messages").get(0);
        assertEquals("uel.navigation.unresolvedname", message.get("code"));
        assertEquals(2, message.get("line"));
        assertEquals(3, message.get("column"));
        assertEquals(2, message.get("endLine"));
        assertEquals(13, message.get("endColumn"));
    }

    @Test
    void runtimeErrorsHaveTheScriptLine() {
        final Map<String, Object> response = evaluator.evaluate("var xs = [1, 2, 3]\nxs[5]", null);
        assertEquals("runtime-error", response.get("status"));
        final Map<String, Object> error = (Map<String, Object>) response.get("error");
        assertEquals(IndexOutOfBoundsException.class.getName(), error.get("exception"));
        assertEquals(2, error.get("line"));
        assertFalse(((List<String>) error.get("stack")).isEmpty());
        assertNull(response.get("value"));
    }

    @Test
    void recordsAndScriptClassesShowTheirFields() {
        final Map<String, Object> point = value(ok("record Point(int x, int y) {}\nnew Point(1, 2)"));
        assertEquals("object", point.get("kind"));
        assertEquals(List.of("x", "y"), list(point, "fields").stream().map(f -> f.get("name")).toList());
    }

    @Test
    void streamsAreReadIntoSequences() {
        final Map<String, Object> sequence = value(ok("names[. != 'Cy']", "{'names': ['Ann', 'Cy', 'Bob']}"));
        assertEquals("sequence", sequence.get("kind"));
        assertEquals("Stream", sequence.get("type"));
        assertEquals("[Ann, Bob]", sequence.get("text"));
        assertEquals(2, sequence.get("size"));
    }

    @Test
    void endlessStreamsAreCut() {
        final Map<String, Object> sequence = value(ok("java.util.stream.Stream.iterate(1, n -> n + 1)"));
        assertEquals(true, sequence.get("truncated"));
        assertEquals(ValueTree.MAX_ITEMS, list(sequence, "items").size());
        assertTrue(((String) sequence.get("text")).endsWith(", …]"));
    }

    @Test
    void redeclaringAVariableIsACompilationError() {
        final Map<String, Object> response = evaluator.evaluate("var x = 1\nvar x = 2", null);
        assertEquals("compile-error", response.get("status"));
        final Map<String, Object> message = list(response, "messages").get(0);
        assertEquals(2, message.get("line"));
        assertEquals(5, message.get("column"));
    }

    @Test
    void methodsNotFoundHaveTheSpanOfTheCall() {
        final Map<String, Object> message = list(evaluator.evaluate("var a = 1\n'abc'.lenght()", null), "messages").get(0);
        assertEquals("uel.method.notfound", message.get("code"));
        assertEquals(List.of(2, 7, 2, 14), List.of(message.get("line"), message.get("column"), message.get("endLine"), message.get("endColumn")));
    }

    @Test
    void runtimeErrorsOnABindingVariableHaveTheirOwnLine() {
        final Map<String, Object> response = evaluator.evaluate("println(1)\nnames.get(limit)", "{'names': ['Ann'], 'limit': 7}");
        assertEquals("runtime-error", response.get("status"));
        assertEquals(2, ((Map<String, Object>) response.get("error")).get("line"));
    }

    @Test
    void warningsHaveTheSpanOfTheirName() {
        final Map<String, Object> response = ok("var minimum = 10\nvar orders = [{'id': 1, 'total': 25}]\norders[.total > minimum]\\id\\#[]");
        final Map<String, Object> warning = list(response, "messages").get(0);
        assertEquals("warning", warning.get("severity"));
        assertEquals(List.of(3, 17, 3, 23), List.of(warning.get("line"), warning.get("column"), warning.get("endLine"), warning.get("endColumn")));
    }

    @Test
    void atTheTopLevelDotIsTheBinding() {
        assertEquals("[10, 20, 30]", value(ok(".", "[10, 20, 30]")).get("text"));
        assertEquals("[20, 30]", value(ok(".[. > 15]\\#[]", "[10, 20, 30]")).get("text"));
        assertEquals("5", value(ok(".v", "{'v': 5}")).get("text"));
    }

    @Test
    void dotAtTheTopLevelWithNoBindingSaysSo() {
        final Map<String, Object> response = evaluator.evaluate(".size()", null);
        assertEquals("compile-error", response.get("status"));
        final Map<String, Object> message = list(response, "messages").get(0);
        assertEquals("uel.self.nobinding", message.get("code"));
        assertEquals(1, message.get("line"));
        assertEquals(1, message.get("column"));
    }
}
