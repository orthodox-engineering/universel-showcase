# Roadmap

Each stage is built on its own branch and merged into `master` when its build passes.

| Stage | What | Status |
|---|---|---|
| 0 | Design agreed ([design.md](design.md)), repository set up | ✅ |
| 1 | `catalogue`: Universel's documents into `catalogue.json` (226 examples, each with an English title) | ✅ |
| 2 | `worker`: runs a script with its binding; typed result tree, positioned errors, printed output | ✅ |
| 3 | `service`: worker pool with time limit, `/api/info`, `/api/catalogue`, `/api/evaluate`, serves the web app | ✅ |
| 4 | `webapp`: navigation, editor, binding editor, result views, errors against the script | ✅ |
| 5 | Docker image, `README`, run and build scripts | ✅ |
| 6 | Universel's brand: theme (dark, light), lock-up and icons, editor and results in brand colours, imagery ([brand.md](brand.md)) | ✅ |

## Later

* Formatting, from Universel's own tooling when it has it. (Syntax colouring done 24 Dec 2026, with Universel's
  grammar's token classes.)
* Sharing a script by link.
* Universel's conformance suite (`*.uelt`) as another set of examples.
* Hosting publicly, only once Universel can restrict what a script may use.
