# Carousel

`createCarousel(track, options)` uses horizontal scroll snap and bounds touch
drags and horizontal wheel gestures to one item. A standard gamepad
can move the focused track with its D-pad or left stick. Give the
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
handles confirmation. Use `details` for a caption below the stage, `listKey` to
reset to the initial index when switching lists, and `dots` to keep dots for
a list longer than five items. Each dot selects its item and has a 44 × 44 px
target. Dot buttons wrap between the arrows when space runs out. The optional `labels` override the French defaults.

## Choice previews

Drive the rendered position from the fractional track position, including
during a drag. Derive each model's angle, place, and size from that position
and its own slot. Settling changes the selection and can start secondary
effects. Keep the model's pose and any running effect continuous. Blend the
room colours and lighting from the same fractional position. Limit each
frame's colour change if a choice or a late-loaded preview moves the target
ahead of the picture. Use a consistent room tint across quality levels.

Looping tracks still report bounded DOM positions. The optional second
`onPosition` argument reports signed wraps since the last callback. A 3D
stage can accumulate those wraps in multiples of the list length to keep
last-to-first and first-to-last motion local. Bridge an instant change on
the same timeline, carrying forward the pose and velocity already on screen.

When a stage draws one model at a time, keep the stage still and use a single
exit-and-entry sequence under 260 ms. The outgoing model leaves from its
current pose. The incoming model starts at the opposite edge and eases
into its rest pose. Reduced motion and 2D fallbacks switch directly.

Apache-2.0. See the repository licence inventory.
