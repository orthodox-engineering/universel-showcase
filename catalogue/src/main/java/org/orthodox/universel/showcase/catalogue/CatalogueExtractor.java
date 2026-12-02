package org.orthodox.universel.showcase.catalogue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import org.orthodox.universel.showcase.catalogue.Catalogue.Document;
import org.orthodox.universel.showcase.catalogue.Catalogue.Example;
import org.orthodox.universel.showcase.catalogue.Catalogue.Expected;
import org.orthodox.universel.showcase.catalogue.Catalogue.Group;
import org.orthodox.universel.showcase.catalogue.Catalogue.Position;
import org.orthodox.universel.showcase.catalogue.Catalogue.Section;
import org.orthodox.universel.showcase.catalogue.Catalogue.Source;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Reads the examples in a Universel checkout's documentation into a {@link Catalogue} (design D5).
 * <p>
 * An example is in a fenced code block whose language is {@code universel}, as Universel's own
 * {@code DocumentationExamplesTest} reads them: the script (after any {@code @title}, {@code @binding} and
 * {@code @timeout} lines),
 * any {@code -->} lines it prints, and its outcome, {@code ==> value [: Type]} or
 * {@code !!! compile|runtime|warning ...}. A block holds one or more examples, each ending at its outcome.
 * <p>
 * Run as {@code CatalogueExtractor <universel-dir> <catalogue.json>}.
 */
public final class CatalogueExtractor {
    private static final String FENCE = "```";
    private static final Pattern HEADING = Pattern.compile("^(#{1,6})\\s+(.*?)\\s*#*\\s*$");

    /** The groups of documents shown, in order: id, title, and the documents' directory or file under docs/. */
    private static final String[][] GROUPS = {
            {"cheat-sheet", "Cheat Sheet", "cheat-sheet.md"},
            {"guide", "User Guide", "user-guide"},
            {"reference", "Reference Guide", "reference"},
            {"spec", "Specification", "specification"},
    };

    private CatalogueExtractor() {}

    public static void main(final String[] args) throws IOException {
        if (args.length != 2) {
            System.err.println("usage: CatalogueExtractor <universel-dir> <catalogue.json>");
            System.exit(2);
        }
        final Path universelDir = Path.of(args[0]);
        final Path output = Path.of(args[1]);
        final Catalogue catalogue = extract(universelDir);
        if (output.getParent() != null) Files.createDirectories(output.getParent());
        new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT).writeValue(output.toFile(), catalogue);
        final long examples = catalogue.groups().stream().flatMap(g -> g.documents().stream())
                .flatMap(d -> d.sections().stream()).mapToLong(s -> s.examples().size()).sum();
        System.out.println("catalogue: " + examples + " examples from " + universelDir.toAbsolutePath().normalize()
                + " (" + catalogue.universel().commit() + ") into " + output);
    }

    /** The catalogue of the examples in the Universel checkout's {@code docs/}. */
    public static Catalogue extract(final Path universelDir) throws IOException {
        final Path docs = universelDir.resolve("docs");
        if (!Files.isDirectory(docs)) throw new IOException("no Universel docs directory at " + docs.toAbsolutePath());
        final List<Group> groups = new ArrayList<>();
        for (String[] group : GROUPS) {
            final List<Document> documents = new ArrayList<>();
            for (Path file : markdownFiles(docs.resolve(group[2]))) {
                final Document document = document(group[0], docs, file);
                if (!document.sections().isEmpty()) documents.add(document);
            }
            if (!documents.isEmpty()) groups.add(new Group(group[0], group[1], documents));
        }
        return new Catalogue(source(universelDir), groups);
    }

    private static List<Path> markdownFiles(final Path fileOrDirectory) throws IOException {
        if (Files.isRegularFile(fileOrDirectory)) return List.of(fileOrDirectory);
        if (!Files.isDirectory(fileOrDirectory)) return List.of();
        try (Stream<Path> files = Files.list(fileOrDirectory)) {
            return files.filter(p -> p.getFileName().toString().endsWith(".md")).sorted().toList();
        }
    }

    /** The document's examples, by section. */
    static Document document(final String groupId, final Path docs, final Path file) throws IOException {
        final String name = file.getFileName().toString().replaceFirst("\\.md$", "");
        final String id = groupId + (groupId.equals(name) ? "" : "/" + name);
        return document(id, docs.relativize(file).toString().replace('\\', '/'),
                Files.readAllLines(file, StandardCharsets.UTF_8));
    }

    static Document document(final String id, final String path, final List<String> lines) {
        String title = null;
        final List<Section> sections = new ArrayList<>();
        String sectionTitle = null;
        int sectionLevel = 1;
        List<Example> examples = new ArrayList<>();
        final List<String> paragraph = new ArrayList<>();   // the prose just before where we are
        boolean paragraphEnded = false;
        int number = 0;

        for (int n = 0; n < lines.size(); n++) {
            final String trimmed = lines.get(n).trim();
            if (trimmed.startsWith(FENCE)) {
                if (!trimmed.equals(FENCE + "universel")) {        // a block of something else: skip it
                    n = closingFence(lines, n);
                    paragraph.clear();
                    continue;
                }
                final int end = closingFence(lines, n);
                String intro = paragraph.isEmpty() ? null : String.join(" ", paragraph);
                for (Example example : examples(lines, n + 1, end)) {
                    examples.add(new Example(id + "/" + (++number), example.title(), example.line(), intro, example.script(),
                            example.binding(), example.timeoutMs(), example.printed(), example.expected()));
                    intro = null;
                }
                paragraph.clear();
                n = end;
                continue;
            }
            final Matcher heading = HEADING.matcher(trimmed);
            if (heading.matches()) {
                final int level = heading.group(1).length();
                if (level == 1 && title == null) {
                    title = heading.group(2);
                } else {
                    if (!examples.isEmpty()) sections.add(new Section(sectionTitle == null ? title : sectionTitle, sectionLevel, examples));
                    examples = new ArrayList<>();
                    sectionTitle = heading.group(2);
                    sectionLevel = level;
                }
                paragraph.clear();
            } else if (trimmed.isEmpty()) {
                paragraphEnded = true;                             // kept until the next block or paragraph
            } else {
                if (paragraphEnded) paragraph.clear();
                paragraphEnded = false;
                paragraph.add(trimmed);
            }
        }
        if (!examples.isEmpty()) sections.add(new Section(sectionTitle == null ? title : sectionTitle, sectionLevel, examples));
        return new Document(id, title == null ? path : title, path, sections);
    }

    /** The line index of the fence closing the block opened at {@code open} (or the last line, if it is not closed). */
    private static int closingFence(final List<String> lines, final int open) {
        for (int n = open + 1; n < lines.size(); n++) if (lines.get(n).trim().startsWith(FENCE)) return n;
        return lines.size() - 1;
    }

    /**
     * The examples in a universel block's lines {@code [from, to)}, each with its document line; their ids and intros
     * are filled in by the caller. Follows Universel's {@code ConformanceSuiteTest.parse}.
     */
    static List<Example> examples(final List<String> lines, final int from, final int to) {
        final List<Example> examples = new ArrayList<>();
        int start = -1;
        String binding = null;
        String title = null;
        Long timeout = null;
        List<String> printed = null;
        final StringBuilder script = new StringBuilder();

        for (int n = from; n < to; n++) {
            final String line = lines.get(n);
            final String trimmed = line.trim();
            if (start < 0) {
                if (trimmed.isEmpty()) continue;                     // blank lines between examples
                start = n + 1;
            }
            if (trimmed.startsWith("-->")) {
                if (printed == null) printed = new ArrayList<>();
                printed.add(trimmed.substring(3).trim());
            } else if (trimmed.startsWith("@title ") && script.isEmpty()) {
                title = trimmed.substring("@title ".length()).trim();
            } else if (trimmed.startsWith("@binding ") && script.isEmpty()) {
                binding = trimmed.substring("@binding ".length()).trim();
            } else if (trimmed.startsWith("@timeout ") && script.isEmpty()) {
                timeout = Long.parseLong(trimmed.substring("@timeout ".length()).trim());
            } else if (trimmed.startsWith("@xfail") && script.isEmpty()) {
                // a known defect: still worth showing, as it is written
            } else if (isOutcome(trimmed)) {
                // The outcome: this line and any outcome lines straight after it.
                final List<Expected> outcomes = new ArrayList<>(List.of(expected(trimmed)));
                while (n + 1 < to && isOutcome(lines.get(n + 1).trim())) outcomes.add(expected(lines.get(++n).trim()));
                examples.add(new Example(null, title, start, null, script.toString().replaceFirst("\n$", ""), binding,
                        timeout, printed, outcomes));
                start = -1;
                binding = null;
                title = null;
                timeout = null;
                printed = null;
                script.setLength(0);
            } else {
                script.append(line).append('\n');
            }
        }
        return examples;
    }

    private static boolean isOutcome(final String trimmed) {
        return trimmed.startsWith("==>") || trimmed.startsWith("!!!");
    }

    private static final Pattern POSITION = Pattern.compile("@(\\d+)(?::(\\d+)(?:-(\\d+):(\\d+))?)?(?:\\s+|$)");

    /**
     * The outcome on an {@code ==>} or {@code !!!} line. A {@code !!!} line may give the message's position after its
     * kind: {@code !!! compile @11:14-11:19 The name "labell"}, {@code !!! warning @5:27 ...},
     * {@code !!! runtime @3 IndexOutOfBoundsException}.
     */
    static Expected expected(final String outcomeLine) {
        final String spec = outcomeLine.substring(3).trim();
        if (outcomeLine.startsWith("==>")) {
            final int typeSeparator = spec.lastIndexOf(" : ");
            return typeSeparator < 0 ? new Expected("value", spec, null)
                    : new Expected("value", spec.substring(0, typeSeparator), spec.substring(typeSeparator + 3).trim());
        }
        for (String kind : new String[] {"compile", "warning", "runtime"}) {
            if (!spec.startsWith(kind)) continue;
            String rest = spec.substring(kind.length()).trim();
            Position position = null;
            final Matcher at = POSITION.matcher(rest);
            if (at.lookingAt()) {
                position = position(at);
                rest = rest.substring(at.end()).trim();
            }
            if (!kind.equals("runtime")) return new Expected(kind, emptyToNull(rest), null, position);
            final String[] parts = rest.split("\\s+", 2);
            return new Expected(kind, parts.length > 1 ? parts[1] : null, emptyToNull(parts[0]), position);
        }
        return new Expected("unknown", spec, null);
    }

    private static Position position(final Matcher at) {
        final int line = Integer.parseInt(at.group(1));
        if (at.group(2) == null) return new Position(line, 0, line, 0);
        final int column = Integer.parseInt(at.group(2));
        if (at.group(3) == null) return new Position(line, column, line, column);
        return new Position(line, column, Integer.parseInt(at.group(3)), Integer.parseInt(at.group(4)));
    }

    private static String emptyToNull(final String s) {
        return s == null || s.isEmpty() ? null : s;
    }

    /** Universel's version and the checkout's commit, when it is a Git checkout. */
    static Source source(final Path universelDir) {
        String version = null;
        try {
            final String pom = Files.readString(universelDir.resolve("pom.xml"));
            final Matcher m = Pattern.compile("<artifactId>universel-build</artifactId>\\s*<version>([^<]+)</version>").matcher(pom);
            if (m.find()) version = m.group(1).trim();
        } catch (IOException ignored) {
            // no build POM: version unknown
        }
        final String commit = git(universelDir, "rev-parse", "--short", "HEAD");
        final String date = commit == null ? null : git(universelDir, "log", "-1", "--format=%cI");
        final String changes = commit == null ? null : git(universelDir, "status", "--porcelain", "--", "docs");
        return new Source(version, commit, date, changes != null && !changes.isBlank());
    }

    private static String git(final Path dir, final String... args) {
        final List<String> command = new ArrayList<>(List.of("git", "-C", dir.toString()));
        command.addAll(List.of(args));
        try {
            final Process process = new ProcessBuilder(command).redirectError(ProcessBuilder.Redirect.DISCARD).start();
            final String out = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8).trim();
            if (!process.waitFor(10, TimeUnit.SECONDS)) {
                process.destroyForcibly();
                return null;
            }
            return process.exitValue() == 0 ? out : null;
        } catch (IOException e) {
            return null;                                        // no git
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new UncheckedIOException(new IOException("interrupted running git", e));
        }
    }
}
