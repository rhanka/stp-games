/** The rules of a platform game seen from the side: no drawing, no storage, no import from elsewhere. `readLevel`, `createState`, then `step` sixty times in a second. */
export { type Body, isWall } from './body';
export { type Camera, createCamera, type Sight, stepCamera } from './camera';
export { createClock } from './clock';
export { type Area, type Gate, type Kind, type Level, type LevelData, type Mark, type Mover, type Placed, readLevel, type Rope, type Sign, SIGNS, type Thrower, TILE, tileAt, type Timed, type Wind } from './level';
export { DT, RATE } from './maths';
export { goneOf, isOn, partOf, placeMover, wayOf } from './movers';
export { ladderAt, PULL } from './hero';
export { copyState, createState, type EventType, type Fall, FEEL, type Feel, type Hero, type Input, type Mode, NOTHING, placeHero, type PlatformEvent, type State, type Thing, thingAt } from './state';
export { step } from './step';
