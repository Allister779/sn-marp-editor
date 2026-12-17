# Changelog

## 0.4.0

Pictures from your computer. Insert › Picture from your computer, paste a picture, or drop one onto the editor: it's scaled to at most 1920 pixels, compressed (WebP, or PNG where it has transparency), and stored at the end of the note as a Markdown reference, `[image-1]: data:…`, which slides use as `![w:800][image-1]`. The editor hides the stored data and puts it back on save, so the note is still a plain Marp deck. A Pictures panel lists them with sizes and use; checks flag missing and unused pictures and very large notes.

## 0.3.0

Presenter view. While presenting, `s` swaps between the audience view and a presenter view with the current and next slide, speaker notes, a timer and a clock. In an exported HTML deck, `p` opens the other view in a second window for a second screen; the two windows stay on the same slide whichever one you drive, and `s` swaps the views in both. Inside Standard Notes, where editors can't open windows, the Second window button saves the HTML deck to open in a browser. Presenting in the editor now uses the same player as exported decks.

## 0.2.0

Custom themes: add a Marp theme from a link (GitHub file pages are converted to the raw file) or by pasting its CSS, under Theme › Manage themes. Themes are stored in the plugin's synced settings, show in the Theme menu, clear the unknown-theme check, and are included in exported HTML decks.

## 0.1.0

First version: live Marp preview, Insert menu, theme picker, writing checks, presenting, and HTML, Markdown and print export.
