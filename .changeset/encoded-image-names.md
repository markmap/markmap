---
'@markmap/canvas': patch
'@markmap/cli': patch
---

Local images whose file names have percent-encoded characters such as `#` or `@` (`C%23.png`) are found again. They were not inlined or drawn, and the CLI could overwrite them with its output.
