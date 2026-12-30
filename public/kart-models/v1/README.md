# Gomme brûlée kart meshes

Flambée with Remi and Essorage with Nox come from the Blender studio's final-2 delivery.
Bras-en-l’Air with Croc and Haltère with Bison come from final-3.

The gzipped WCR1 geometry retains the six slots, pivots, materials and colour UVs.
The meshes were simplified for the game's frame and archive budgets. Each machine
shares one 512 × 512 colour atlas across its three tiers.

A model entry consists of three WCR1 tiers, an `atlas/<name>-color.webp`, and its
name in `models.json`. Keep coordinates in metres with +Y up and −Z forward.
Each wheel is local to its pivot. Unused slots are empty. Check the eight-kart
frame and release archive before publishing. Put revisions to published files
in a new version directory.
