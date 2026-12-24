# Universel Showcase: design

The Universel Showcase is a workbench for the Universel expression language that you run on
your own machine as one Docker image. You type a Universel script, run it, and see its result laid out by its type
(a value, a string, a list, a set, a map or a table), or see its compilation errors against the lines and columns
they are about. Every example in Universel's cheat sheet, user guide, reference guide and specification is in the
navigation on the left, ready to load into the editor as a starting point.

## Decisions

| # | Decision |
|---|----------|
| D1 | **Free-hand scripts come first.** The editor is a scratch pad: type any script, run it, change it. The documentation examples are starting points loaded into it, not the only things that can run. |
| D2 | **Local only.** The showcase is a Docker image you download and run yourself (or run from the repo). Universel can run programs (`sh`, `run`), read and write files and call HTTP, and nothing guards against that yet, so the showcase is **never hosted publicly** until Universel has guards that restrict what a script may use. |
| D3 | **One image, one service.** A Spring Boot service serves the web app (React, built with Vite) and the API. Scripts run in separate worker JVMs that the service starts, never in the service itself. |
| D4 | **Workers can be killed.** Java 21 cannot stop a thread, so a script that loops for ever is stopped by killing its worker process after a time limit; the service then starts another. |
| D5 | **Examples come from the docs.** A build step reads every ` ```universel ` block in Universel's `docs/` (cheat sheet, user guide, reference, specification), using the same rules as Universel's `DocumentationExamplesTest`, into `catalogue.json`. Nothing is copied by hand, and the catalogue records the Universel commit it came from. |
| D6 | **Bindings.** A binding editor beside the script takes any Universel expression, and its value is bound to the script: a map's keys become the script's names (`{'v': 5, 'names': ['Ann', 'Cy']}`); for any other value (a list, a set, a string, a number, an object) its properties and methods do (with `[10, 20, 30]`, the script can say `size()`). At the top level `.` is the binding itself (`.[. > 15]\#[]`). A value of `null` is no binding. |
| D7 | **Results are typed trees.** The worker sends the result as a tree with a kind per node (scalar, string, list, set, array, map, object, null) and its types, with Universel's own text rendering, and the web app picks a view by kind. |
| D8 | **Not in the first version:** sharing scripts by link, syntax colouring and formatting (these wait for Universel's own tooling, which will provide the colouring and formatting), and public hosting (D2). | *Syntax colouring done 24 Dec 2026, from Universel's grammar (stage 13).*
| D9 | **Universel's brand** ("Pathfinder", 2 Dec 2026): dark by default with a light mode, the lock-up in the app bar, the brand's fonts self-hosted. See [brand.md](brand.md). |

## The screen

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ Universel Showcase                                   [search examples]       Local only │
├───────────────────────┬──────────────────────────────────────────────────────────┤
│ ▸ Scratch pad         │ User Guide › 5. Collections › Sorting and reshaping       │
│ ▾ Cheat Sheet         │ "sortBy orders them by a key you give with a function"    │
│   ▸ Basics            │ ┌ Script ──────────────────────────────────────────────┐ │
│   ▾ Select            │ │ 1  var people = [{'name': 'Cy', 'age': 40},          │ │
│     • var staff = …   │ │ 2                {'name': 'Ann', 'age': 31}]          │ │
│ ▾ User Guide          │ │ 3  people.sortBy(p -> p.age)\name\#[]                 │ │
│   ▾ 5. Collections    │ └──────────────────────────────────────────────────────┘ │
│     • Sorting …  ◀    │ ▸ Binding  {'v': 5}                                       │
│ ▸ Reference Guide     │ [Run  Ctrl+Enter]  [Reset to example]                     │
│ ▸ Specification       │──────────────────────────────────────────────────────────│
│                       │ Result  List<String> · ArrayList · 2 items   matches doc  │
│                       │ [ View | Table | Tree | Text ]                  12 ms     │
│                       │   0  Ann                                                  │
│                       │   1  Cy                                                   │
│                       │ ▸ Printed output                                          │
└───────────────────────┴──────────────────────────────────────────────────────────┘
```

* **Navigation (left).** The scratch pad, then each document, its sections and its examples, each named in plain
  English by the document's `@title` (its first line of code when it has none); the code itself is in the editor. A search box filters by code and heading. Each example has its own address
  (`#/guide/05-collections/12`), so it can be bookmarked.
* **Script (middle).** An editor with line numbers. Choosing an example puts it in the editor, shows its heading
  and the doc's sentence before it, and runs it. Ctrl+Enter runs whatever is in the editor; *Reset to example*
  puts the example back. Edits to the scratch pad are kept in the browser between visits.
* **Binding.** A collapsible editor for any Universel expression, whose value is bound to the script (D6).
  Examples that declare `@binding` fill it in. The result's header names the binding's class.
* **Result (below).** A header with the static type (from the compiler), the runtime class and the size, the time
  taken, and, while the script is still the doc's original, whether the result matches what the doc says
  (`==>`). Below it, the result in its best view, with tabs for the others. Anything the script printed is shown
  under the result.

## Results

| Result | Default view | Other views |
|---|---|---|
| Number, boolean, character, enum, date, time, duration | the value, large, with its type | Text |
| String | the text in a fixed-width block, line breaks kept, `""` when empty | Text |
| List, array | a numbered list; plain values as chips | Tree, Text |
| Set | chips, marked unordered | Tree, Text |
| Map | a table of keys and values | Tree, Text |
| List of maps with the same keys (`select ...`) | a table: a row per item, a column per key | Tree, Text |
| Record or other object | its fields as a table, where it has any | Text |
| Stream or iterator (a navigation not collected with `\#[]`) | read once, up to the limit, and shown as a list | Tree, Text |
| Nested collections | a tree that opens and closes; tables nest in cells | Text |
| `null` | `null`, with the static type | |

*Text* is always Universel's own rendering, as the documents show it (`[Ann, Cy]`, `{tea=2, cake=4}`).
Results are limited to 1,000 items per collection and 8 levels deep, with a note of what was left out, and a
value met again inside itself is shown as a reference, not followed.

## Errors

**Traffic lights.** Green is a result; amber is a result with warnings (or a script stopped at the time limit);
red is an error. Warnings are amber everywhere they show: the status, the message, the marked part of the
excerpt and the underline in the editor; errors are red.

**Compilation errors** are listed with their line and column. Each shows the line of the script it is about,
with the part of the line marked (or a caret at the column), and the same part is underlined in the editor.
Clicking an error moves the editor's cursor there. Universel gives every compilation message a
position, given in one of two ways, and the worker reads both:

1. the message's related AST node, whose token image has a start and end line and column (every semantic error
   and warning);
2. *line N, column M* in the message text (syntax and lexical errors).

A message with neither (from an older Universel) is listed without a position.

**Checking against the documents.** An example's outcome may be several outcome lines, each message with its
position (Universel's notation): `!!! compile @11:14-11:19 The name "labell"`, `!!! warning @5:27-5:33 ...`,
`!!! runtime @3 IndexOutOfBoundsException`, and a value with its warnings (`==> [Ann]` then `!!! warning @...`).
While the script is the document's own, the result's badge says whether it is what the document says: every listed
message there, with its text and at its position; and when positions are given, no messages the document does not
list. Its tooltip shows each outcome line with ✓ or ✗ and why.

**Runtime errors** show the exception's class and message, the script line it came from (the stack frame in
`script.uel`), with that line shown as for compilation errors, and the stack trace, folded.

**Time limit.** A script that runs longer than the limit (5 seconds by default) is stopped (D4) and reported as
such.

## How it is built

```mermaid
flowchart LR
  B[Browser: React web app] -->|/api| S[Spring Boot service<br/>web app and API]
  S -->|JSON lines on stdin and stdout| W1[Worker JVM<br/>Universel]
  S --> W2[Worker JVM<br/>Universel]
  D[Universel docs/] -->|build: catalogue extractor| C[(catalogue.json)]
  C --> S
```

| Module | What it is |
|---|---|
| `catalogue` | Reads Universel's Markdown documents into `catalogue.json`: documents, sections, examples, each with its script, binding, expected outcome and printed lines, and the doc's sentence before it. |
| `worker` | A small Java program on Universel's classpath. It reads one request per line on its standard input, runs it, and writes the response as one line to its real standard output (what scripts print is captured separately). |
| `service` | Spring Boot. Serves the web app and the API, keeps a pool of workers, and stops and replaces a worker that runs past the time limit. Has no Universel on its own classpath. |
| `webapp` | React, Vite and MUI, with CodeMirror as the editor. |
| `docker` | The image: Temurin 21, a non-root user, the service, the workers' classpath and the built web app. |

### API

| Call | What it does |
|---|---|
| `GET /api/info` | The showcase's version and the Universel version and commit the catalogue and workers came from. |
| `GET /api/catalogue` | The documents, sections and examples. |
| `POST /api/evaluate` | Runs `{"script": "...", "binding": "{'v': 5}", "timeoutMs": 5000}` (the binding is any Universel expression); answers with the outcome below. |

```json
{
  "status": "ok | compile-error | runtime-error | binding-error | timeout | internal-error",
  "staticType": "List<String>",
  "bindingType": "LinkedHashMap",
  "value": { "kind": "list", "type": "ArrayList", "text": "[Ann, Cy]", "size": 2,
             "items": [ { "kind": "string", "type": "String", "text": "Ann" }, ... ] },
  "printed": "...",
  "messages": [ { "severity": "error", "code": "uel.syntax", "message": "...", "source": "script",
                  "line": 1, "column": 3, "endLine": 1, "endColumn": 3 } ],
  "error": { "exception": "java.lang.IndexOutOfBoundsException", "message": "...", "source": "script",
             "line": 1, "causes": [], "stack": ["..."] },
  "compileMs": 40, "runMs": 2
}
```

Positions are 1-based and inclusive; a column of 0 means only the line is known. A message's or error's `source`
is `script` or `binding`: binding errors are shown against the binding editor. `internal-error` is Universel or the
worker failing, not the script.

### Workers

The service starts a small pool of workers (two by default) when it starts. A request takes a free worker,
writes the request and waits for the answer up to the time limit. If the limit passes, the service kills the
worker, starts a new one and answers `timeout`. A worker that dies is replaced the same way. Each worker runs one
script at a time.

## Running it

```shell
docker run --rm -p 127.0.0.1:8080:8080 universel-showcase
```

Then open <http://localhost:8080>. For development, the service runs from Maven and the web app from Vite, which
sends `/api` to the service.
