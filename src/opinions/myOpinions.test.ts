import { describe, expect, it } from 'vitest';
import { initialFlowState, nextFocusTarget, reduceFlow } from './flow';
import { resolveMyOpinionsLoad, resolveSignOutResult } from './MyOpinions';
import { formatUtcDay, texts } from './texts';

describe('MyOpinions load and sign-out behavior', () => {
  it('keeps export and erasure available when signed in whatever age says or mine/all returns', () => {
    const noneAge = resolveMyOpinionsLoad(
      { ok: true, value: { kind: null, age: 'none' } },
      { ok: false, error: 'adult_required' },
    );
    expect(noneAge.view).toBe('ready');
    if (noneAge.view === 'ready') {
      expect(noneAge.listLoaded).toBe(false);
      expect(noneAge.error).toBe(texts.listUnavailable);
    }

    const declaredAge = resolveMyOpinionsLoad(
      { ok: true, value: { kind: 'adult', age: 'declared' } },
      { ok: false, error: 'adult_required' },
    );
    expect(declaredAge.view).toBe('ready');
    if (declaredAge.view === 'ready') {
      expect(declaredAge.listLoaded).toBe(false);
      expect(declaredAge.error).toBe(texts.realCheckBody);
    }

    const failedList = resolveMyOpinionsLoad(
      { ok: true, value: { kind: 'adult', age: 'verified' } },
      { ok: false, error: 'no_answer' },
    );
    expect(failedList.view).toBe('ready');
    if (failedList.view === 'ready') {
      expect(failedList.listLoaded).toBe(false);
      expect(failedList.error).toBe(texts.listUnavailable);
    }

    const unauth = resolveMyOpinionsLoad(
      { ok: true, value: { kind: null, age: 'none' } },
      { ok: false, error: 'unauthenticated' },
    );
    expect(unauth.view).toBe('unauthenticated');
  });

  it('distinguishes sign-out 204 from 401 and keeps signed in on other errors', () => {
    expect(resolveSignOutResult({ ok: true, value: null })).toEqual({
      status: 'signed_out',
      clearDevice: true,
      message: 'Vous êtes déconnecté.',
    });
    expect(resolveSignOutResult({ ok: false, error: 'unauthenticated' })).toEqual({
      status: 'already_signed_out',
      clearDevice: true,
      message: "Vous n'étiez plus connecté.",
    });
    expect(resolveSignOutResult({ ok: false, error: 'no_answer' })).toEqual({
      status: 'still_signed_in',
      clearDevice: false,
      message: texts.stillSignedIn,
    });
  });
});

describe('backupsUntil wording in UTC', () => {
  it('formats a known UTC day and keeps the undated wording for null or invalid days', () => {
    expect(formatUtcDay('2027-01-15', 'fr-FR')).toBe('15 janvier 2027');
    expect(formatUtcDay('2027-02-30', 'fr-FR')).toBeNull();
    expect(formatUtcDay(null, 'fr-FR')).toBeNull();

    expect(texts.backupsLater('2027-01-15')).toBe(
      'Les copies de sauvegarde seront vidées au plus tard le 15 janvier 2027.',
    );
    expect(texts.withdrawnBody('2027-01-15')).toBe(
      'Votre avis a été retiré. Les copies de sauvegarde seront vidées au plus tard le 15 janvier 2027.',
    );
    expect(texts.erasedBody('2027-01-15')).toBe(
      'Effacé. Les copies de sauvegarde seront vidées au plus tard le 15 janvier 2027.',
    );

    expect(texts.backupsLater(null)).toBe('Les copies de sauvegarde sont vidées plus tard.');
    expect(texts.withdrawnBody(null)).toBe('Votre avis a été retiré. Les copies de sauvegarde sont vidées plus tard.');
    expect(texts.erasedBody(null)).toBe('Effacé. Les copies de sauvegarde sont vidées plus tard.');
  });
});

describe('focus restoration, exact labels, and session reset', () => {
  it('restores focus to Envoyer mon avis on cancel without stealing focus on mount', () => {
    expect(nextFocusTarget('idle', 'idle')).toBe('none');
    expect(nextFocusTarget('ask_year', 'idle')).toBe('send_button');
    expect(nextFocusTarget('edit', 'idle')).toBe('send_button');
    expect(nextFocusTarget('review', 'idle')).toBe('send_button');
    expect(nextFocusTarget('sign_in_unsaved', 'idle')).toBe('send_button');
    expect(nextFocusTarget('idle', 'checking_me')).toBe('heading');
  });

  it('uses the required wording for unsaved sign-in, uncertain send, and MyOpinions entry', () => {
    expect(texts.storageRefusedSignIn).toBe(
      'Cet appareil ne peut pas garder votre brouillon. Copiez votre texte avant de vous connecter.',
    );
    expect(texts.signInAnyway).toBe('Me connecter quand même');
    expect(texts.sendUncertain).toBe('Nous ne savons pas si votre avis est arrivé.');
    expect(texts.allMyOpinions).toBe('Tous mes avis');
    expect(texts.backToPanel).toBe('Retour');
  });

  it('resets flow state when MyOpinions reports sign-out or erasure', () => {
    const start = {
      ...initialFlowState({
        gameId: 'example',
        returnTo: '/',
        deviceAdult: true,
        draft: { stars: 4, text: 'Bien' },
      }),
      me: { kind: 'adult', age: 'declared' as const },
      step: 'sent' as const,
      baselineKnown: true,
    };
    const signedOut = reduceFlow(start, { type: 'SESSION_ENDED', erased: false }, 2026);
    expect(signedOut.state.step).toBe('idle');
    expect(signedOut.state.me).toBeNull();
    expect(signedOut.state.deviceAdult).toBe(false);
    expect(signedOut.state.draft).toEqual({ stars: 4, text: 'Bien' });

    const erased = reduceFlow(start, { type: 'SESSION_ENDED', erased: true }, 2026);
    expect(erased.state.step).toBe('idle');
    expect(erased.state.me).toBeNull();
    expect(erased.state.deviceAdult).toBe(false);
    expect(erased.state.draft).toEqual({ stars: null, text: '' });
  });
});
