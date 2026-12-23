import { options, type VNode } from 'preact';
import { tied } from '../core/words';

/** Ties the French punctuation to its word in every text that the page shows, wherever it comes from. */
export function tieTexts() {
  const before = options.vnode;
  options.vnode = (vnode: VNode) => {
    // A text is a node without a type, whose props are the text itself.
    const text = vnode as unknown as { type: unknown; props: unknown };
    if (text.type === null && typeof text.props === 'string') text.props = tied(text.props);
    before?.(vnode);
  };
}
