# Carousel

`createCarousel(track, options)` uses horizontal scroll snap and bounds touch
drags to one item. Give the
track equally spaced direct children, with the first and last able to snap to
the centre. Import `carousel.css` with the host's design tokens.

Indices are zero-based. `index` is the settled item (`-1` with no
items). `position` is the fractional logical scroll offset. `onPosition` runs
at most once per animation frame. `onSettle` runs when the settled index
changes, including initialization. Disabled items stay in navigation order
and expose `aria-disabled`. `loop` wraps arrows and touch at the ends.
Call `refresh()` after a layout or item change and `destroy()` on removal.

Preact's `Carousel` takes a `label`, `items` with stable IDs, and the core
options. It refreshes on resize and item changes. Pass a canvas as
`background` and draw from `onPosition`. Supply `lockedReason` for a locked
item and disable its confirmation action in the supplied content. The host
handles confirmation. The optional `labels` override the French defaults.

Apache-2.0. See the repository licence inventory.
