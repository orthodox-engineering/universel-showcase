# Website

A one-page introduction to Universel, in its brand, with how to run the showcase, published at
<https://orthodox-engineering.github.io/universel-showcase/>. It is static and self-contained (its fonts, icons and
screenshot are in `assets/`).

* **Publishing:** GitHub Pages serves this folder. The workflow `.github/workflows/website.yml` publishes it whenever
  it changes on `master` (or when run by hand from the Actions tab). The repository's Pages source must be set once to
  GitHub Actions: Settings → Pages → Build and deployment → Source: GitHub Actions.

* **The showcase's image:** set `IMAGE` near the end of `index.html` (and the same name in the command and the
  Docker Hub link in the "Try it" section, for readers without JavaScript).
* **Preview:** `python3 -m http.server -d website 8000`, then open <http://localhost:8000>.
* **The screenshot** (`assets/showcase.png`) is the showcase in dark mode at 1440 × 900.
