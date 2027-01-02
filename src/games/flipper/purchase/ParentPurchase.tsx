import './panel.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import { language } from '../../../core/i18n';
import { canPlayTable, mayOpenPurchase } from '../../../shell/flipperPurchase';
import { Unlock } from '../../../shell/learning/Unlock';
import { learning } from '../../../shell/learning/store';
import { buyTables, checkoutNeedsCheck, playPrice, recheckCheckout } from './checkout';

const words = {
  en: {
    parent: 'For parents', close: 'Close',
    buy: (price: string) => `Unlock eight more tables for ${price}`, restore: 'Restore purchase',
    terms: 'A one-time purchase opens the eight remaining tables.',
    wait: 'Checking with Google Play…', unavailable: 'Google Play is unavailable right now.',
    empty: 'Google Play found no purchase to restore.', pending: 'The tables open when Google Play confirms the purchase.',
  },
  fr: {
    parent: 'Pour les parents', close: 'Fermer',
    buy: (price: string) => `Ouvrir les huit autres tables pour ${price}`, restore: 'Restaurer l’achat',
    terms: 'Un achat unique ouvre les huit autres tables.',
    wait: 'Vérification auprès de Google Play…', unavailable: 'Google Play est indisponible pour le moment.',
    empty: 'Google Play n’a trouvé aucun achat à restaurer.', pending: 'Les tables s’ouvriront après confirmation de l’achat par Google Play.',
  },
};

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
