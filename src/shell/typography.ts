import { options, type VNode } from 'preact';
import { tied } from '../core/words';

/** What @preact/signals makes of a signal shown as it is, `<p>{status}</p>`: it writes each new value in the page without another vnode. */
const SIGNAL_TEXT = 'ReactiveTextNode';

/** Ties the French punctuation to its word in every text that the page shows, wherever it comes from. */
export function tieTexts() {
  const before = options.vnode;
  options.vnode = (vnode: VNode) => {
    // A text is a node without a type, whose props are the text itself.
    const text = vnode as unknown as { type: { displayName?: string } | null; props: unknown };
    if (text.type === null) {
      if (typeof text.props === 'string') text.props = tied(text.props);
    } else if (text.type.displayName === SIGNAL_TEXT) {
      const { data } = text.props as { data: { readonly value: unknown } };
      text.props = {
        data: {
          get value() {
            const { value } = data;
            return typeof value === 'string' ? tied(value) : value;
          },
        },
      };
    }
    before?.(vnode);
  };
}
