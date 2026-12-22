---
'@markmap/render': patch
'@markmap/cli': patch
---

Replace characters XML forbids, such as form feed or ESC, with U+FFFD in SVG text instead of writing an SVG that viewers refuse to open.
