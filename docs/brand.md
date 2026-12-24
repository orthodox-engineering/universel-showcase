# Brand

The showcase is the first thing to wear Universel's brand, "Pathfinder", chosen on 2 December 2026.

![The brand guide](brand/brand-guide.png)

* **Mark:** the U drawn as a path down through a tree's nodes and back up. The start node is Beacon Amber, the bottom
  node a ring, the end node a ringed dot. The stroke is Signal Teal on dark, Deep Teal on light. Keep clear space of half
  the mark's height; never recolour, stretch or add effects.
* **Wordmark:** plain lowercase **universel**, Space Grotesk 600: Mist on Midnight, Midnight on light.
* **Palette:** Midnight `#0B1426`, Midnight Panel `#13203A`, Signal Teal `#2DD4BF`, Deep Teal `#0F766E`,
  Beacon Amber `#F5B83D`, Mist `#E6EDF5`, Slate `#64748B`, Muted `#7F8FA8`.
* **States:** success `#34D399`, warning `#F5B83D`, error `#F87171`, info `#2DD4BF`.
* **Code:** keyword `#F5B83D`, name `#E6EDF5`, operator `#2DD4BF`, string `#A7F3D0`, number `#FDBA74`, comment `#64748B`;
  on light backgrounds keyword `#B45309`, name `#0B1426`, operator `#0F766E`, string `#047857`, number `#C2410C`.
* **Type:** Space Grotesk for headings, Inter for reading, JetBrains Mono for code.
* **Imagery:** map contours and dotted routes joining nodes, in two colours, low contrast, used sparingly.

## Where it is

The brand belongs to Universel; this repository holds copies of the files the showcase uses. Change the brand in
Universel's brand kit, not here:

| Here | What |
|---|---|
| `webapp/src/brand/brand.json`, `brand.css` | the tokens |
| `webapp/src/brand/mark-on-dark.svg`, `mark-on-light.svg`, `icon.svg` | the mark and the app icon |
| `webapp/src/brand/fonts/` | Space Grotesk, Inter and JetBrains Mono, Latin, 400–700 (SIL Open Font License), self-hosted so the showcase works offline |
| `webapp/public/icons/` | the favicon and app icons (16 to 512) |
| `docs/brand/` | the lock-ups and the brand guide, for this documentation |

## How the showcase uses it

* **Theme** (`webapp/src/brand/theme.ts`): dark by default (Midnight, with Midnight Panel for cards and the editor),
  light mode on Mist with white panels. Signal Teal (Deep Teal in light) for links, focus, selection and the chosen
  example; Beacon Amber for the primary action, Run. Space Grotesk for headings, Inter for the rest, JetBrains Mono
  for every script, result and message.
* **States:** green a result, amber a warning, red an error. In light mode the state colours are too light to read as
  text, so they mark icons, borders and tints, and the text stays Midnight.
* **Identity:** the lock-up in the app bar, the favicon and app icons, a web manifest.
* **Imagery, sparingly:** faint contours and a dotted route through the mark's three nodes behind the empty state
  ("Pick an example, or write a script"), never behind the working panes; the three nodes lit in turn while a worker
  runs a script; ✓ ⚠ ✗ in the state colours beside each example run in this visit.
* **Code** is shown exactly as written: ligatures are off everywhere (JetBrains Mono would draw `->` as an arrow).
* **Syntax colouring** in the editor, with Universel's own token classes (its grammar, `editors/syntax` in the Universel
  repository): keywords and word operators amber, operators and `${…}` teal, strings mint, numbers orange, comments
  slate (`brand.json`, `syntax`); on light backgrounds, deeper tones of the same hues (`syntaxLight`), to read as text.
