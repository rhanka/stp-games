// Made by scripts/music/loops.mjs. The door needs only the names, before it asks for the player.
export const RECORDED_IDS = ['ile-au-tresor', 'neuf-mondes', 'odyssee', 'tour-du-monde', 'vingt-mille-lieues'] as const;

export type RecordedId = typeof RECORDED_IDS[number];

export const isRecorded = (id: string): id is RecordedId => (RECORDED_IDS as readonly string[]).includes(id);
