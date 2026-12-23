import { h, options, render } from 'preact';
import { signal } from '@preact/signals';
import { act } from 'preact/test-utils';
import { expect, it } from 'vitest';
import { installPage, page } from './testPage';
import { tieTexts } from './typography';

it('ties the punctuation of every text of the page, also one cut in two by a value', async () => {
  installPage();
  const before = options.vnode;
  tieTexts();
  const name = 'Serpent';
  const told = signal('Bords fermés : glisse !');
  const show = (text: string) => act(() => render(
    h('main', { title: 'Un : deux' }, h('h1', null, name, ' : comment jouer'), h('p', null, text), h('p', null, told), h('p', null, 12)), page.root as unknown as Element,
  ));
  const texts = () => page.root.querySelectorAll('h1').concat(page.root.querySelectorAll('p')).map((element) => element.textContent);
  await show('Prêt ?');
  expect(texts()).toEqual(['Serpent\u00a0: comment jouer', 'Prêt\u00a0?', 'Bords fermés\u00a0: glisse\u00a0!', '12']);
  await show('Fini !');
  expect(texts()[1]).toBe('Fini\u00a0!');
  // A signal writes its new value by itself, without a render.
  for (const [said, shown] of [['Vague 1 : prêt ?', 'Vague 1\u00a0: prêt\u00a0?'], ['Gagné !', 'Gagné\u00a0!'], ['', ''], ['Encore !', 'Encore\u00a0!']]) {
    await act(() => { told.value = said; });
    expect(texts()[2]).toBe(shown);
  }
  options.vnode = before;
});
