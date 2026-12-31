# Descent workshop

Open the development site with `?debug=descent`. The prototype has its own start, pause and
finish, with a choice of skis or snowboard. It does not read or write game
progress. The catalogue and the existing round use their usual entry point.

Drag a thumb sideways to turn. Hold in the centre or pull down to crouch.
Release from a crouch to jump. The arrow keys steer, and ↓ or Space crouch. On a standard
controller, use the left stick and the bottom face button or right trigger.
Start pauses and resumes. The route markers are optional. Amber flags mark
the two natural lips.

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
- The stock 3D renderer shades the terrain strips and the trees. The
  mountain profile, metre-scale snow relief and near-field grain provide
  parallax at three scales. A bounded trail retains the last roughly
  48 metres of edge marks in world space. Powder uses a small particle
  pool. This uses the engine's existing frame budget, with no custom
  terrain shader or scrolling track texture. The sketch's GPU times are
  estimates.
- `DrawRider` in `rider.ts` receives position, equipment and posture in
  world units. It is the replacement point for the eventual rig. The
  debug round is silent because the existing ski score is synthesized
  and the repository has no matching recorded snow or wind cues.
