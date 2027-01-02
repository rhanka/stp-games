import './panel.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import { language } from '../../../core/i18n';
import { canPlayTable, mayOpenPurchase } from '../../../shell/flipperPurchase';
import { Unlock } from '../../../shell/learning/Unlock';
import { learning } from '../../../shell/learning/store';
import { buyTables, checkoutNeedsCheck, playPrice, recheckCheckout } from './checkout';
import * as words from './texts';

export function ParentPurchase({ table, onClose }: { table: string; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [approved, setApproved] = useState<string>();
  const [quote, setQuote] = useState<Awaited<ReturnType<typeof playPrice>> | null>();
  const [status, setStatus] = useState<'waiting' | 'unavailable' | 'empty' | 'pending'>();
  const action = useRef(false);
  const code = learning.state.value.settings.code;
  const allowed = code !== null && code === approved;
  const t = words[language];
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    void recheckCheckout();
    void playPrice().then(price => { if (active) setQuote(price ?? null); });
    return () => { active = false; };
  }, [allowed]);

  async function transact(buy: boolean) {
    if (!allowed || action.current || !mayOpenPurchase.peek() || learning.state.peek().settings.code !== approved) return;
    if (buy && (!quote || checkoutNeedsCheck.peek())) return;
    action.current = true;
    setStatus('waiting');
    const result = buy && quote ? await buyTables(quote)
      : await recheckCheckout() ? 'empty' : 'unavailable';
    action.current = false;
    if (canPlayTable(table)) onClose();
    else setStatus(result === 'owned' || result === 'cancelled' ? undefined : result);
  }

  return <dialog ref={dialog} class="flipper-purchase" aria-label={t.parent}
    onKeyDown={event => event.stopPropagation()} onClose={onClose}>
    <h2>{t.parent}</h2>
    {code !== null && (!allowed ? <Unlock onUnlock={() => setApproved(code)} /> : <>
      {quote && <>
        <p>{t.terms}</p>
        <button type="button" disabled={status === 'waiting' || checkoutNeedsCheck.value} onClick={() => void transact(true)}>
          {t.buy(new Intl.NumberFormat(language, { style: 'currency', currency: quote.currency }).format(Number(quote.value)))}
        </button>
      </>}
      <button type="button" disabled={status === 'waiting'} onClick={() => void transact(false)}>{t.restore}</button>
      {status ? <p role="status">{status === 'waiting' ? t.wait : t[status]}</p>
        : quote === null && <p role="status">{t.unavailable}</p>}
    </>)}
    <button type="button" onClick={() => dialog.current?.close()}>{t.close}</button>
  </dialog>;
}
