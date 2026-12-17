# Marp Slides for Standard Notes

A [Standard Notes](https://standardnotes.com) editor for writing slide decks
in [Marp](https://marp.app) Markdown, the format built on
[Marpit](https://marpit.marp.app). Write slides as Markdown in a note, see
them rendered beside the text, and present or export them, without the note
ever leaving Standard Notes.

## What it does

- **Live preview.** Every slide renders with Marp as you type, side by side
  with the text, stacked on small screens, or as a slide grid. The slide
  under your cursor is highlighted; click a slide to jump to its source.
- **Pictures from your computer.** Insert › Picture from your computer,
  paste a picture, or drop one onto the editor. It's shrunk, compressed and
  stored inside the note (so it syncs and stays encrypted with it), and the
  slide gets a short tag like `![w:800][image-1]`. The Pictures button lists
  what's stored.
- **Insert menu** for the Marp syntax that's hard to remember: title slides,
  inverted and coloured slides, page numbers, headers and footers, sized,
  background and split-screen images, headings that fill the width, speaker
  notes, per-slide styles and two-column layouts.
- **Theme picker** for Marp's built-in themes (default, gaia, uncover) and
  your own. It writes the `theme:` line in the front matter for you.
- **Custom themes.** Under **Theme › Manage themes**, add any Marp theme CSS
  from a link (a GitHub file page works) or by pasting it. Themes are saved
  in the plugin's settings, which Standard Notes encrypts and syncs, so
  they're on every device and nothing is downloaded while you write. Use
  **Update** to fetch a new version of a theme added from a link.
- **Writing checks** that catch the mistakes that make a deck render wrong:
  - a `---` straight after text, which Markdown turns into a heading instead
    of a new slide (one click adds the missing blank line)
  - a `---` straight after an HTML line, which merges two slides
  - slides whose content runs off the bottom edge
  - missing `marp: true` front matter, unknown themes, inline `style`
    attributes, local image paths and empty slides
- **Present** right in the note, with a **presenter view**: press `s` to
  swap between the audience view and a view with the current and next
  slide, speaker notes, a timer and a clock.
- **Two screens** from an exported HTML deck: press `p` and the other view
  opens in a second window. Both windows stay on the same slide whichever
  one you use, and `s` swaps which window shows which view, so you can put
  the audience view on the projector and keep the presenter view on your
  laptop.
- **Export** a self-contained HTML deck that plays in any browser, with
  presenter view, second-window support, speaker notes and a slide
  overview, or save the Markdown, print to PDF, or copy either to the
  clipboard.
- Follows your Standard Notes theme, respects locked notes and the
  spellcheck setting, and shows a short summary in the notes list.

Keys: <kbd>Ctrl/⌘ + Enter</kbd> new slide · <kbd>Ctrl/⌘ + /</kbd> speaker
note · <kbd>Ctrl/⌘ + Shift + P</kbd> present. The **?** button opens a Marp
cheat sheet.

## Install

1. In Standard Notes (desktop or web), open **Preferences › General ›
   Advanced options › Install external plugin**.
2. Paste this address and confirm:
   `https://allister779.github.io/sn-marp-editor/ext.json`
3. Open a note, choose **Marp Slides** from the note's editor menu, and start
   writing. In an empty note, **Insert › Starter deck** gives you a short
   example to edit.

The plugin loads from GitHub Pages, so Standard Notes needs an internet
connection to open it. Marp's built-in themes also load their fonts from an
online font service. Your notes stay in Standard Notes: the plugin runs in
a sandboxed frame and sends nothing anywhere.

## Pictures

Slides can use pictures from the web (`![w:600](https://…)`) or pictures
stored in the note. Stored pictures are Markdown reference definitions at the
end of the note:

```markdown
![bg right:40%][image-1]

[image-1]: data:image/webp;base64,UklGR…
```

The editor hides those long lines and adds them back when it saves, so the
note stays a normal Marp deck that Marp CLI or VS Code can render too.
Pictures are scaled to at most 1920 pixels on the long edge and compressed:
a typical photo ends up around 100–300 KB. Every picture makes the note
bigger, and Standard Notes syncs the whole note, so remove pictures you stop
using (the checks point them out).

## Presenting on two screens

Standard Notes runs editors in a restricted frame: they can't open new
windows or go fullscreen. So for a projector or second monitor:

1. Choose **Export › HTML deck** (or **Second window** while presenting,
   which does the same) and open the saved file in your browser.
2. Press `p`. A second window opens with the presenter view.
3. Drag the audience window to the projector and press `f` there for
   fullscreen. If the views end up on the wrong screens, press `s`.

Keys while presenting: arrows, Space or a clicker to move · `s` swap views ·
`p` second window · `n` notes (audience view) · `o` all slides · `t` restart
the timer (click the timer to pause) · `f` fullscreen · `Esc` stop.

## How it works

Standard Notes runs editor plugins as web pages in a frame and talks to them
through the official
[component relay](https://github.com/standardnotes/component-relay). The
note's text is the Markdown; nothing else is stored in it. The view mode and
split position are saved as plugin preferences.

Opened straight in a browser instead of inside Standard Notes, the editor
runs in demo mode and keeps its text in that browser, which is useful for
trying changes.

| File | Purpose |
|------|---------|
| `src/main.js` | The editor: rendering, sync between text and slides, menus, presenting, export |
| `src/deck.js` | Reads a deck: front matter, slide boundaries, and the writing checks |
| `src/themes.js` | Custom themes: reading, fetching and storing theme CSS |
| `src/snippets.js` | The Insert menu entries and the starter deck |
| `src/sn.js` | Connection to Standard Notes, and demo mode |
| `src/export.js`, `src/runtime.js` | The exported HTML deck and its slide player |
| `src/vendor/` | Standard Notes' component relay, included as a prebuilt file |
| `build.mjs` | Bundles everything with esbuild and writes `ext.json` |
| `.github/workflows/publish.yml` | Builds on every push to `main` and publishes to GitHub Pages |

## Develop

```bash
npm install
npm run build     # builds into dist/
npm run dev       # builds and serves dist/ at http://localhost:8001
```

To try a development build inside Standard Notes, install
`http://localhost:8001/ext.json` as an external plugin.

## Licence

AGPL-3.0, the same as Standard Notes' component relay, which this plugin
includes. Marp is MIT-licensed.

## Using a custom theme

For example, the FOSS UAV theme from the presentations repo:

1. Open **Theme › Manage themes**.
2. Paste `https://github.com/Allister779/presentations/blob/main/themes/fossuav.css`
   and choose **Add**.
3. Pick **fossuav** from the Theme menu, or put `theme: fossuav` in the front
   matter.

A theme is a CSS file whose first comment names it, `/* @theme name */`. It
can build on a built-in theme with `@import 'default';`. Images or fonts it
links to load from wherever they're hosted.
