import { useState } from 'preact/hooks';
import { Button } from '../components';
import { ratings, type Rating } from './store';
import { texts } from './texts';

interface LastChange {
  news: string;
  /** Puts back what the change replaced. Absent once used. */
  undo?: () => void;
}

export interface RatingChanges {
  readonly last: LastChange | null;
  save(rating: Rating): void;
  remove(): void;
  /** Forgets the last change: it can no longer be undone. */
  settle(): void;
}

/** Changes the rating of one game, and remembers the last change to undo it. */
export function useRatingChanges(gameId: string): RatingChanges {
  const [last, setLast] = useState<LastChange | null>(null);
  const write = (rating: Rating | undefined) => {
    if (rating) ratings.put(gameId, rating);
    else ratings.remove(gameId);
  };
  const change = (rating: Rating | undefined, news: string) => {
    const previous = ratings.get(gameId);
    write(rating);
    setLast({
      news,
      undo() {
        write(previous);
        setLast({ news: texts.undone });
      },
    });
  };
  return {
    last,
    save: (rating) => change(rating, texts.saved),
    remove: () => change(undefined, texts.removed),
    settle: () => setLast(null),
  };
}

/** Says what just changed, with its undo. There is no time limit. Always in the page, so that the text is announced. */
export function RatingNews({ last, onUndone }: { last: LastChange | null; onUndone(): void }) {
  return (
    <div class="rating-news">
      <p role="status">{last?.news}{last && !ratings.kept.value && ` ${texts.notKept}`}</p>
      {last?.undo && (
        <Button
          onClick={() => {
            last.undo!();
            onUndone();
          }}
        >
          {texts.undo}
        </Button>
      )}
    </div>
  );
}
