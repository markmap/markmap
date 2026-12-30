---
'@markmap/parse': patch
---

Read an `<img>` tag whose other attributes contain underscores, dots or colons, such as `data_id` or `xml:lang`, instead of dropping the image, and read `width`/`height` values with an uppercase `PX` unit.
