# Gomme brûlée kart meshes

The moving meshes come from the Blender studio's final-4 delivery. The package includes
low and medium. The garage uses medium at high detail. Each kart uses one 512 × 512
colour atlas across its tiers.

WCR2 keeps the WCR1 palette and part encoding. The first six slots still hold the
shell, glass and wheels. Header byte 6 gives the total slot count. Each additional
slot has local vertices and a pivot. Coordinates are in metres with +Y up and −Z forward.

Flambée appends the lid and three sausages. Bras-en-l’Air appends two arms with
four empty slots after each arm for the bend joints. Essorage appends the door,
drum, laundry and water. Haltère appends the shaft, four empty slots for the bend
joints and the two weights. The two `.car` files and the atlas use the same name
listed in `models.json`.
