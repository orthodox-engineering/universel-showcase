# Website

A one-page introduction to Universel, in its brand, with how to run the showcase. It is static and self-contained
(its fonts, icons and screenshot are in `assets/`), so any static host can serve it, GitHub Pages included.

* **The showcase's image:** set `IMAGE` near the end of `index.html` (and the same name in the command and the
  Docker Hub link in the "Try it" section, for readers without JavaScript).
* **Preview:** `python3 -m http.server -d website 8000`, then open <http://localhost:8000>.
* **The screenshot** (`assets/showcase.png`) is the showcase in dark mode at 1440 × 900.
