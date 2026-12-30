---
'@markmap/canvas': patch
'@markmap/cli': patch
---

Inline a local image whose URL has a query or fragment, such as `img.png?v=2` or `img.png#width=100`, instead of reporting it as an unsupported image type. PNG export in Node reads such images too, instead of leaving them out.
