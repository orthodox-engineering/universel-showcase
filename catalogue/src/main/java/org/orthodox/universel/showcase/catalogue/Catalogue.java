package org.orthodox.universel.showcase.catalogue;

import java.util.List;

/**
 * The examples in Universel's documentation, as the showcase's navigation shows them: groups (the cheat sheet, the
 * user guide, the reference guide, the specification), their documents, the documents' sections and the sections'
 * examples. Written as {@code catalogue.json}.
 *
 * @param universel where the examples came from
 * @param groups    the groups of documents, in the order they are shown
 */
public record Catalogue(Source universel, List<Group> groups) {

    /**
     * The Universel checkout the examples were read from.
     *
     * @param version    Universel's version (its build POM's)
     * @param commit     the checkout's commit, abbreviated, or null when it is not a Git checkout
     * @param commitDate the commit's date (ISO 8601), or null
     * @param modified   whether the checkout's documents had changes not yet committed
     */
    public record Source(String version, String commit, String commitDate, boolean modified) {}

    /** A set of documents: the cheat sheet, the user guide, ... */
    public record Group(String id, String title, List<Document> documents) {}

    /**
     * A Markdown document with examples.
     *
     * @param id       the document's id, unique in the catalogue: its group's id and its file's name, as
     *                 {@code guide/05-collections}
     * @param title    the document's title (its first {@code #} heading)
     * @param path     the document's path under Universel's {@code docs/}
     * @param sections its sections that have examples, in order
     */
    public record Document(String id, String title, String path, List<Section> sections) {}

    /** A section of a document (a {@code ##} heading or deeper), with its examples. */
    public record Section(String title, int level, List<Example> examples) {}

    /**
     * One example: a script and what the document says it gives.
     *
     * @param id        the example's id, unique in the catalogue: its document's id and its number in the document,
     *                  as {@code guide/05-collections/12}
     * @param title     the example's name in plain English ({@code @title}), shown in the navigation; null when the
     *                  document gives none
     * @param line      the line of the document where the script starts
     * @param intro     the document's paragraph just before the example, when the example starts its code block;
     *                  Markdown, as written
     * @param script    the script
     * @param binding   the {@code @binding} expression (any value), or null
     * @param timeoutMs the {@code @timeout}, or null
     * @param printed   the lines the document says the script prints ({@code -->}), or null when it does not say
     * @param expected  what the document says the script gives: one or more consecutive outcome lines (at most one
     *                  value, and any compilation errors, warnings or runtime error)
     */
    public record Example(String id, String title, int line, String intro, String script, String binding, Long timeoutMs,
                          List<String> printed, List<Expected> expected) {}

    /**
     * The outcome a document shows for an example.
     *
     * @param kind      {@code value} ({@code ==>}), {@code compile}, {@code runtime} or {@code warning} ({@code !!!})
     * @param text      the value's text, or the message fragment the error or warning contains; may be null for
     *                  errors and warnings
     * @param type      the value's simple class name ({@code ==> 11 : Integer}) or the runtime exception's name;
     *                  null when not given
     * @param position  where the message is ({@code !!! compile @11:14-11:19 ...}), or null when not given
     */
    public record Expected(String kind, String text, String type, Position position) {
        public Expected(final String kind, final String text, final String type) {
            this(kind, text, type, null);
        }
    }

    /**
     * A place in the script, as {@code @L}, {@code @L:C} or {@code @L:C-L:C}: 1-based and inclusive; a column of 0 is
     * not given ({@code @L}), and the end is the start when only one column is given.
     */
    public record Position(int line, int column, int endLine, int endColumn) {}
}
