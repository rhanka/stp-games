/** Things and a lamp to move until their shadows draw a shape. A title gives its own shadows: `shadow: shadowsOf(stages)`. */
import { useState } from 'preact/hooks';
import { foundFrom, type Pose, type Stage } from '../../shadows/shadow';
import { Shadows } from '../../shadows/Shadows';
import { say, type SheetProps } from '../parts';
import { texts } from '../texts';

export const shadowsOf = (stages: Readonly<Record<string, Stage>>) => function Shadow({ table, act, gesture }: SheetProps<'shadow'>) {
  const stage = stages[gesture.stage];
  const key = `shadow ${gesture.stage}`;
  /** A sheet that was closed opens again as it was left. */
  const [pose, setPose] = useState<Pose>(() => Object.values(table.drafts.get(key) ?? {}).map(Number));
  const now = pose.length ? pose : stage.start;
  const [found, setFound] = useState(() => foundFrom(stage, now) !== null);
  return (
    <>
      {gesture.text && <p>{say(gesture.text)}</p>}
      <Shadows
        stage={stage}
        pose={now}
        onPose={(next) => {
          table.drafts.set(key, Object.fromEntries(next.map((place, i) => [i, String(place)])));
          setPose(next);
          act(() => table.sound('move'));
        }}
        onFound={() => setFound(true)}
      />
      {found && <button type="button" class="n-button n-main" onClick={() => act(table.complete)}>{texts.goOn}</button>}
    </>
  );
};
