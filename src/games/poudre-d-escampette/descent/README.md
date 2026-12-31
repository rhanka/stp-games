# The alpine bowl

Open Poudre d’escampette from the catalogue. The 3–6 band has the original game.
Other bands, and the catalogue without an age filter, open the alpine bowl.
The game uses the shell’s equipment, view, sound and pause controls. A descent abandoned before the finish starts again
from the top on the next visit.
The alpine bowl has its own score and stars under the `combe` part.

Drag a thumb sideways to turn. Hold to crouch, including while steering.
Release from a crouch to jump. The arrow keys steer, and ↓ or Space crouch. On a standard
controller, use the left stick and the bottom face button or right trigger.
Amber flags mark the two natural lips.

## Corrections to the architecture sketch

- A turn with an eight-degree slip angle is a skid. The solver caps the
  change in velocity heading by available lateral grip, while equipment
  heading leads it. Steering the board changes its edge more slowly and
  allows a larger arc than the skis.
- Keep course distance horizontal and calculate the ground tangent from the
  along- and across-slope grades. Use `9.81 m/s²` and one step every `1/60 s`.
  Use the magnitude of horizontal and vertical velocities for the airborne
  speed readout. The playable maximum is a deliberate 110 km/h cap. The
  sketch's quadratic drag above 28 m/s is too weak to enforce its proposed
  cap. Its time and speed for the steep pitch cannot be deduced from
  terminal speed alone.
- Snow contact has four profiles for edge grip, resistance, skidding and
  spray. Powder planes progressively. The course uses two shared terrain
  lips, release-to-pop, ballistic flight and a landing projection. Crouching
  absorbs some impact. The descent does not add speed by banking a carve
  or landing.
- At 1,200 m a rider would average just 48 km/h over 90 seconds. This
  course spans 1,920 horizontal metres to allow a sustained run at the
  requested speeds. The natural lips replace the park and mogul modules
  in the sketch.
- The common sound engine synthesizes the wind, the running and sliding edges, and the landing.
  It follows the shared sound control.

## Studio artwork

The descent renderer uses the shared 3D scene, model atlas, particle discs and adaptive
quality meter. Six terrain models are reused and filled over several frames. Its
snow material blends the four surface masks per pixel. The recent
tracks and the rider's shadow use a small streamed mesh that follows that same terrain.
The panoramic bands come from separate Blender renders of the day scene's distant
massif and closer ridge.

Sacha uses two weighted joints per vertex and blends nine sampled poses from the studio
armature. The grab is a visual pose in the air and takes no additional input.
The first screen paints with placeholders, then starts fetching the panorama and
the selected equipment. Failed panorama requests can retry during the round. The medium step renders at 1.5 pixels per CSS pixel in
portrait. The lower steps reduce resolution and select the lighter rider mesh.

To regenerate the binary meshes and WebP texture payloads, make a copy of `Poudre_Studio.blend` and run
the studio's `export_descent.py` against that copy in Blender 4.5.18 with four threads.
Pass an output directory and then `rider`, `ridges` or `near`. Run those three commands
in sequence, then `node scripts/ski-descent.mjs <output directory>` from the repo.
The original scene is read-only.
