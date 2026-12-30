---
title: Magic comments
---

Magic comments fold or color chosen branches. They are invisible in other Markdown renderers.

```markmap
## heading 1

- item 1 <!-- markmap: foldAll -->
  - item 1.1
    - item 1.1.1
  - item 1.2
    - item 1.2.1
- item 2

## heading 2 <!-- markmap: fold -->

- item 3
  - item 3.1
- item 4
  - item 4.1
```

A magic comment starts with `markmap:`, followed by one or more actions separated by spaces, such as `<!-- markmap: fold color=red -->`.

## Supported actions

### fold

Fold the current node only.

### foldAll

Fold the current node and all its descendants, so unfolding reveals one level at a time.

### color

Color the current node and all its descendants, until one of them sets its own color.

```markmap
# Project

## Plan <!-- markmap: color=red -->

- Goals
- Budget <!-- markmap: color=#2980b9 -->
  - This year

## Build

- Code
```

Any CSS color works. Put it in quotes if it has spaces: `color="rgb(41 128 185)"`.

CSS variables work too. Give them a fallback, because pages and exported images may not have the variable: `color="var(--brand, red)"`.

It wins over the [`color` and `colorDepth`](options.md#color) options. For the `classic` and `cards` themes; `minimal` ignores it.
