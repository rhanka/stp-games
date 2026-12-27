// Isolated component for the "not old enough" branch.
// Today it explains sign-in is not possible and everything else still works.
// It will later be replaced by a parent invitation flow. Do not ask any e-mail here.
import type { RefObject } from 'preact';
import { Button } from '../components';
import { texts } from './texts';

export interface NotOldEnoughProps {
  readonly headingRef?: RefObject<HTMLHeadingElement | null>;
  readonly onClose?: () => void;
}

export function NotOldEnough({ headingRef, onClose }: NotOldEnoughProps) {
  return (
    <div class="account-form">
      <h3 ref={headingRef} tabIndex={-1}>{texts.notOldEnoughTitle}</h3>
      <p>{texts.notOldEnoughBody}</p>
      {onClose && (
        <div class="actions">
          <Button onClick={onClose}>{texts.close}</Button>
        </div>
      )}
    </div>
  );
}
