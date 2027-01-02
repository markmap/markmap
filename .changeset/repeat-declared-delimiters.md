---
'@markmap/plugin-math': patch
---

Draw formulas with `\DeclarePairedDelimiter` when they are converted again, such as after an edit, and when they declare `\abs`, `\norm` or another command that already exists. They turned into their TeX source.
