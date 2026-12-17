// Marp snippets offered in the Insert menu.
//   where: 'cursor'    insert at the caret (text after | becomes the selection)
//          'slide-top' insert as the first line of the current slide
//          'global'    insert as a global directive right after the front matter
// A | in the text marks what gets selected after inserting, so the writer can
// type over the placeholder straight away.

export const SNIPPETS = [
  { group: 'Slides', items: [
    { id: 'starter', label: 'Starter deck (for an empty note)', where: 'starter' },
    { id: 'slide', label: 'New slide', where: 'cursor', text: '\n\n---\n\n# |Title|\n' },
    { id: 'lead', label: 'Title slide (centred)', where: 'slide-top', text: '<!-- _class: lead -->' },
    { id: 'invert', label: 'Inverted colours', where: 'slide-top', text: '<!-- _class: invert -->' },
    { id: 'nopage', label: 'Hide this page number', where: 'slide-top', text: '<!-- _paginate: false -->' },
    { id: 'bgcolor', label: 'Background colour', where: 'slide-top', text: '<!-- _backgroundColor: |#1b2b40| -->' },
    { id: 'textcolor', label: 'Text colour', where: 'slide-top', text: '<!-- _color: |#ffffff| -->' },
  ] },
  { group: 'Whole deck', items: [
    { id: 'paginate', label: 'Page numbers on every slide', where: 'global', text: '<!-- paginate: true -->' },
    { id: 'footer', label: 'Footer on every slide', where: 'global', text: '<!-- footer: "|Footer text|" -->' },
    { id: 'header', label: 'Header on every slide', where: 'global', text: '<!-- header: "|Header text|" -->' },
    { id: 'ratio43', label: '4:3 slides', where: 'global', text: '<!-- size: 4:3 -->' },
  ] },
  { group: 'Images', items: [
    { id: 'picture', label: 'Picture from your computer…', where: 'picture' },
    { id: 'img', label: 'Image from the web', where: 'cursor', text: '![|description|](https://)' },
    { id: 'imgw', label: 'Image, set width', where: 'cursor', text: '![w:|400|](https://)' },
    { id: 'bg', label: 'Background image', where: 'cursor', text: '![bg](|https://|)' },
    { id: 'bgright', label: 'Background on the right', where: 'cursor', text: '![bg right:|40%|](https://)' },
    { id: 'bgleft', label: 'Background on the left', where: 'cursor', text: '![bg left:|40%|](https://)' },
    { id: 'bgcontain', label: 'Background, whole image', where: 'cursor', text: '![bg contain](|https://|)' },
    { id: 'bgdark', label: 'Background, darkened', where: 'cursor', text: '![bg brightness:|0.4|](https://)' },
  ] },
  { group: 'Text', items: [
    { id: 'fit', label: 'Heading that fills the width', where: 'cursor', text: '# <!-- fit --> |Big statement|' },
    { id: 'note', label: 'Speaker note', where: 'cursor', text: '<!--\n|What to say on this slide.|\n-->' },
    { id: 'scoped', label: 'Style for this slide only', where: 'cursor', text: '<style scoped>\n|section { font-size: 28px; }|\n</style>' },
    { id: 'columns', label: 'Two columns', where: 'cursor', text: '<style scoped>\n.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1em; }\n</style>\n\n<div class="cols">\n<div>\n\n|Left column|\n\n</div>\n<div>\n\nRight column\n\n</div>\n</div>' },
    { id: 'math', label: 'Maths (block)', where: 'cursor', text: '$$\n|E = mc^2|\n$$' },
  ] },
];

export const SNIPPET_BY_ID = Object.fromEntries(SNIPPETS.flatMap((g) => g.items).map((s) => [s.id, s]));

export const STARTER = `---
marp: true
theme: default
paginate: true
---

<!-- _class: lead -->
<!-- _paginate: false -->

# Presentation title

Your name · date

---

## Agenda

1. First point
2. Second point
3. Third point

<!--
Speaker notes go in HTML comments like this one.
-->

---

## Images and layouts

- Insert › Images adds pictures, backgrounds and split layouts
- Insert › Slides adds title slides, colours and page-number controls
- Checks lists anything that won't render the way you expect

---

# <!-- fit --> Thank you
`;
