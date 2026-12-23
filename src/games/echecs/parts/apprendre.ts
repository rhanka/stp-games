/** The chess school: loaded when the player chooses "Apprendre", so that a game against the computer does not carry it. */
import { School, type SchoolBoard } from '../school';
import { store } from '../store';

/** What the game receives as `ctx.part`. */
const createSchool = (board: SchoolBoard, lesson: string | undefined): School => new School(board, store, lesson);
export type CreateSchool = typeof createSchool;
export default createSchool;
