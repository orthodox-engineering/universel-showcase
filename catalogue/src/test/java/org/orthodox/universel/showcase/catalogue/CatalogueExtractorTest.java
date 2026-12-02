package org.orthodox.universel.showcase.catalogue;

import org.junit.jupiter.api.Test;
import org.orthodox.universel.showcase.catalogue.Catalogue.Document;
import org.orthodox.universel.showcase.catalogue.Catalogue.Example;
import org.orthodox.universel.showcase.catalogue.Catalogue.Expected;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

class CatalogueExtractorTest {

    private static Document document(final String markdown) {
        return CatalogueExtractor.document("guide/01-start", "user-guide/01-start.md", markdown.lines().toList());
    }

    @Test
    void examplesAreReadBySectionWithTheParagraphBeforeThem() {
        final Document document = document("""
                # 1. Getting started

                Some words before any section.

                ## Sums
                Universel adds
                numbers:

                ```universel
                1 + 2
                ==> 3
                ```

                ```java
                int ignored = 1;
                ```

                ```universel
                var a = 1
                a + 1
                ==> 2 : Integer

                'x'
                ==> x
                ```

                ## No examples here

                ### Errors
                ```universel
                1 +
                !!! compile
                [1][5]
                !!! runtime IndexOutOfBoundsException Index 5
                ```
                """);

        assertEquals("1. Getting started", document.title());
        assertEquals(List.of("Sums", "Errors"), document.sections().stream().map(Catalogue.Section::title).toList());
        assertEquals(3, document.sections().get(1).level());

        final List<Example> sums = document.sections().get(0).examples();
        assertEquals(3, sums.size());
        assertEquals("guide/01-start/1", sums.get(0).id());
        assertEquals(10, sums.get(0).line());
        assertEquals("Universel adds numbers:", sums.get(0).intro());
        assertEquals("1 + 2", sums.get(0).script());
        assertEquals(new Expected("value", "3", null), sums.get(0).expected().get(0));

        assertNull(sums.get(1).intro(), "the java block in between is not prose");
        assertEquals("var a = 1\na + 1", sums.get(1).script());
        assertEquals(new Expected("value", "2", "Integer"), sums.get(1).expected().get(0));
        assertNull(sums.get(2).intro(), "only the first example of a block has the paragraph");
        assertEquals("guide/01-start/3", sums.get(2).id());

        final List<Example> errors = document.sections().get(1).examples();
        assertEquals(new Expected("compile", null, null), errors.get(0).expected().get(0));
        assertEquals(new Expected("runtime", "Index 5", "IndexOutOfBoundsException"), errors.get(1).expected().get(0));
        assertEquals("guide/01-start/5", errors.get(1).id());
    }

    @Test
    void bindingsTimeoutsAndPrintedLines() {
        final List<Example> examples = document("""
                ```universel
                @title Doubling a value
                @binding {'v': 5}
                @timeout 500
                println(v)
                v * 2
                --> 5
                ==> 10
                ```
                """).sections().get(0).examples();

        final Example example = examples.get(0);
        assertEquals("Doubling a value", example.title());
        assertEquals("{'v': 5}", example.binding());
        assertEquals(500L, example.timeoutMs());
        assertEquals("println(v)\nv * 2", example.script());
        assertEquals(List.of("5"), example.printed());
        assertEquals("user-guide/01-start.md", document("x").path(), "a document without a title is named by its path");
    }

    @Test
    void outcomesWithPositionsAndSeveralOutcomeLines() {
        final List<Example> examples = document("""
                ```universel
                var minimum = 20
                orders[.total > minimum]
                ==> [Ann]
                !!! warning @2:17-2:23 "minimum" is the variable minimum
                1 +
                !!! compile @1:3
                [1][5]
                !!! runtime @1 IndexOutOfBoundsException Index 5
                var a = labell
                b.lenght()
                !!! compile @1:9-1:14 The name "labell"
                !!! compile @2:3-2:10 Method named "lenght"
                ```
                """).sections().get(0).examples();

        assertEquals(4, examples.size());
        assertEquals(List.of(new Expected("value", "[Ann]", null),
                             new Expected("warning", "\"minimum\" is the variable minimum", null, new Catalogue.Position(2, 17, 2, 23))),
                     examples.get(0).expected());
        assertEquals(new Expected("compile", null, null, new Catalogue.Position(1, 3, 1, 3)), examples.get(1).expected().get(0));
        assertEquals(new Expected("runtime", "Index 5", "IndexOutOfBoundsException", new Catalogue.Position(1, 0, 1, 0)),
                     examples.get(2).expected().get(0));
        assertEquals(2, examples.get(3).expected().size());
        assertEquals("var a = labell\nb.lenght()", examples.get(3).script());
        assertEquals(new Catalogue.Position(2, 3, 2, 10), examples.get(3).expected().get(1).position());
    }

    @Test
    void warningsAndMessageFragments() {
        assertEquals(new Expected("warning", "never used", null), CatalogueExtractor.expected("!!! warning never used"));
        assertEquals(new Expected("compile", "could not be resolved", null),
                CatalogueExtractor.expected("!!! compile could not be resolved"));
        assertEquals(new Expected("value", "a : b", "String"), CatalogueExtractor.expected("==> a : b : String"));
        assertEquals(new Expected("compile", "@Deprecated's target", null),
                     CatalogueExtractor.expected("!!! compile @Deprecated's target"), "@ starts a position only before a digit");
    }

    /**
     * Against the Universel checkout beside this one (when there is one): every run of outcome lines in a universel block of
     * the four groups' documents becomes one example.
     */
    @Test
    void everyExampleInUniverselsDocumentsIsRead() throws IOException {
        final Path docs = Path.of(System.getProperty("universel.docs", "../../universel/docs"));
        assumeTrue(Files.isDirectory(docs), "no Universel checkout at " + docs);

        final Catalogue catalogue = CatalogueExtractor.extract(docs.getParent());
        final long read = catalogue.groups().stream().flatMap(g -> g.documents().stream())
                .flatMap(d -> d.sections().stream()).mapToLong(s -> s.examples().size()).sum();

        long outcomes = 0;
        for (String place : List.of("cheat-sheet.md", "user-guide", "reference", "specification")) {
            final Path path = docs.resolve(place);
            try (Stream<Path> files = Files.isDirectory(path) ? Files.list(path) : Stream.of(path)) {
                for (Path file : files.filter(p -> p.toString().endsWith(".md")).toList()) outcomes += outcomeLines(file);
            }
        }
        assertEquals(outcomes, read);
        assertEquals(List.of("cheat-sheet", "guide", "reference", "spec"),
                catalogue.groups().stream().map(Catalogue.Group::id).toList());
        assertFalse(catalogue.universel().version() == null);
    }

    private static long outcomeLines(final Path file) throws IOException {
        long count = 0;
        boolean inUniversel = false, previousWasOutcome = false;
        for (String line : Files.readAllLines(file, StandardCharsets.UTF_8)) {
            final String trimmed = line.trim();
            final boolean outcome = inUniversel && (trimmed.startsWith("==>") || trimmed.startsWith("!!!"));
            if (trimmed.startsWith("```")) inUniversel = !inUniversel && trimmed.equals("```universel");
            else if (outcome && !previousWasOutcome) count++;                 // consecutive outcome lines: one example
            previousWasOutcome = outcome;
        }
        return count;
    }
}
