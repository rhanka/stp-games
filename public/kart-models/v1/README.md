# Gomme brûlée kart meshes

Flambée with Remi and Essorage with Nox come from the Blender studio's final-2 delivery.
The gzipped WCR1 geometry retains the six slots, pivots, materials and colour UVs.
The meshes were simplified for the game's frame and archive budgets. The colour atlases are resized from the studio exports.

For Bras-en-l’Air with Croc or Haltère with Bison, add the three WCR1 tiers and
`atlas/<name>-color.webp`, then add `bras-en-l-air` or `haltere` to `models.json`.
The same six slots apply, with unused slots empty. Keep the coordinates in metres, +Y up,
−Z forward, and keep each wheel local to its pivot as in the studio export.
Check the eight-kart frame and the release archive before publishing. Put revisions to
already published files in a new version directory.
