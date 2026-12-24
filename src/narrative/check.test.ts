// The proofs of a scenario, and the comparison with a machine that plays every order.
import { assert, test } from 'vitest';
import type { Scenario } from './format';
import { check, words } from './check';
import { holds } from './rules';

/** These scenarios are changed on purpose into wrong ones: their type would refuse them. */
type Loose = any;
const both = (text: string) => ({ fr: text, en: text });
const hints = [both('Il faut la clé.'), both('Regarde sous le pot.'), both('La clé ouvre la porte.')];

/** A tiny escape game: a key under a pot opens the door. Tests change one thing in it. */
const tiny = (): Loose => ({
  format: 1,
  id: 'tiny',
  version: 1,
  kind: 'escape',
  title: both('Petit'),
  goal: both('Sors.'),
  age: 7,
  minutes: 1,
  players: 1,
  chapters: [{ id: 'dedans', title: both('Dedans'), roam: true }, { id: 'dehors', title: both('Dehors') }],
  start: 'cour',
  facts: { cle: { type: 'thing', name: both('La clé'), text: both('Une clé.') } },
  scenes: [
    {
      id: 'cour',
      chapter: 'dedans',
      name: both('La cour'),
      text: [both('Une cour.')],
      steps: [
        { id: 'pot', label: both('Le pot'), gives: ['cle'] },
        { id: 'porte', label: both('La porte'), uses: ['cle'], wrong: both('Non.'), hints, to: 'jardin' },
      ],
    },
    { id: 'jardin', chapter: 'dehors', name: both('Le jardin'), text: [both('Dehors !')], ending: 'success' },
  ],
});
const changed = (change: (scenario: Loose, yard: Loose) => void) => {
  const scenario = tiny();
  change(scenario, scenario.scenes[0]);
  return check(scenario);
};
const says = ({ errors }: { errors: string[] }, pattern: RegExp) => assert.ok(errors.some((text) => pattern.test(text)), `${pattern} expected in:\n${errors.join('\n') || 'no error'}`);
const clue = (text: string) => ({ type: 'clue', name: both('Indice'), text: both(text) });
const question = (more: Loose) => ({
  look: 'dials',
  text: both('Combien ?'),
  slots: [{ id: 'nombre' }],
  options: ['1', '2', '3'],
  answer: { nombre: '2' },
  ...more,
});

/** Every title is here by its directory. The list may be empty. */
const scenarios = import.meta.glob<Scenario>('../games/*/scenario.json', { import: 'default', eager: true });
test(`the scenarios of the games pass, ${Object.keys(scenarios).length} today`, () => {
  for (const [file, scenario] of Object.entries(scenarios)) {
    const { errors, warnings, facts } = check(scenario);
    assert.deepEqual({ errors, warnings }, { errors: [], warnings: [] }, file);
    if (scenario.kind === 'escape') assert.ok(scenario.play?.clock && facts.time, `${file}: an escape game has a clock`);
  }
});

test('the tiny scenario passes', () => {
  const { errors, warnings, facts } = check(tiny());
  assert.deepEqual({ errors, warnings }, { errors: [], warnings: [] });
  assert.equal(facts.endings, 1);
});

test('a key locked behind its own door is refused', () => {
  says(changed((_s, yard) => { yard.steps[0].needs = ['porte']; }), /^pot: never opens, it waits for porte/);
  says(changed((_s, yard) => { yard.steps[0].needs = ['porte']; }), /no success ending/);
});

test('a way that leaves something needed behind is a dead end', () => {
  const leave = (s: Loose, yard: Loose, needs?: string[]) => {
    s.scenes.push({ id: 'pont', chapter: 'dehors', text: [both('Un pont.')], steps: [{ id: 'passer', label: both('Passer'), needs: ['cle'], to: 'jardin' }] });
    yard.steps.push({ id: 'filer', label: both('Filer'), needs, to: 'pont' });
  };
  says(changed((s, yard) => leave(s, yard)), /dead end at "pont" after filer, without cle/);
  assert.deepEqual(changed((s, yard) => leave(s, yard, ['pot'])).errors, []);
});

test('a lucky guess must not lead to a dead end', () => {
  const guess = (s: Loose, yard: Loose, needs?: string[]) => {
    s.facts.chiffre = clue('Deux.');
    yard.steps.push({ id: 'lire', label: both('Lire'), gives: ['chiffre'] });
    yard.steps.push({ id: 'coffre', label: both('Le coffre'), ask: question({ from: ['chiffre'] }), wrong: both('Non.'), hints, to: 'cave' });
    s.scenes.push({ id: 'cave', chapter: 'dehors', text: [both('Une cave.')], steps: [{ id: 'sortir', label: both('Sortir'), needs, to: 'jardin' }] });
  };
  says(changed((s, yard) => guess(s, yard, ['chiffre'])), /dead end at "cave" after coffre/);
  assert.deepEqual(changed((s, yard) => guess(s, yard)).errors, []);
});

test('one way out is enough, and a group counts', () => {
  const friends = (count: number) => changed((s, yard) => {
    for (const id of ['ane', 'oie', 'chat']) s.facts[id] = { type: 'memory' };
    yard.steps.push(...['ane', 'oie', 'chat'].map((id) => ({ id: `avec-${id}`, label: both(`Avec ${id}`), gives: [id], reply: [both('Viens !')] })));
    yard.steps.push({ id: 'filer', label: both('Filer'), needs: [{ count: 2, of: ['ane', 'oie', 'chat'] }], to: 'pont' });
    s.scenes.push({
      id: 'pont',
      chapter: 'dehors',
      text: [both('Un pont.')],
      steps: [{ id: 'pousser', label: both('Pousser'), needs: [{ count, of: ['ane', 'oie', 'chat'] }], to: 'jardin' }],
    });
  });
  assert.deepEqual(friends(2).errors, []);
  says(friends(3), /dead end at "pont"/);
});

test('an answer must be the only one that the clues allow', () => {
  const ask = (more: Loose) => changed((s, yard) => {
    s.facts.chiffre = clue('Plus de un.');
    yard.steps.push({ id: 'lire', label: both('Lire'), gives: ['chiffre'] });
    yard.steps.push({ id: 'coffre', label: both('Le coffre'), ask: question({ from: ['chiffre'], ...more }), wrong: both('Non.'), hints, reply: [both('Clac.')] });
  });
  const rule = (body: Loose) => ({ rules: [{ clues: ['chiffre'], text: both('Relis.'), ...body }] });
  says(ask(rule({ not: { nombre: ['1'] } })), /coffre: the clues also allow {"nombre":"3"}/);
  assert.deepEqual(ask({ ...rule({ not: { nombre: ['1'] } }), also: [{ nombre: '3' }] }).errors, []);
  assert.deepEqual(ask(rule({ is: { nombre: '2' } })).errors, []);
  says(ask(rule({ is: { nombre: '3' } })), /the answer breaks the rule/);
  assert.match(ask({}).warnings.join(), /coffre: no rules/);
});

test('an order is proven with "before" and "next"', () => {
  const order = (rules: Loose[]) => changed((s, yard) => {
    s.facts.recit = clue('L’un après l’autre.');
    yard.steps.push({ id: 'lire', label: both('Lire'), gives: ['recit'] });
    yard.steps.push({
      id: 'ranger',
      label: both('Ranger'),
      wrong: both('Non.'),
      hints,
      reply: [both('Bien rangé.')],
      ask: {
        look: 'order',
        text: both('Range.'),
        slots: [{ id: 'un' }, { id: 'deux' }, { id: 'trois' }],
        options: ['a', 'b', 'c'],
        words: { a: both('a'), b: both('b'), c: both('c') },
        once: true,
        answer: { un: 'a', deux: 'b', trois: 'c' },
        from: ['recit'],
        rules: rules.map((body) => ({ clues: ['recit'], text: both('Relis.'), ...body })),
      },
    });
  });
  assert.deepEqual(order([{ before: ['a', 'b'] }, { next: ['b', 'c'] }]).errors, []);
  says(order([{ before: ['a', 'b'] }]), /ranger: the clues also allow/);
});

test('texts are complete, clean and short', () => {
  says(changed((s) => { delete s.goal.en; }), /^goal: no text in en/);
  says(changed((s) => { s.goal.fr = "L'air"; }), /^goal: straight quote in fr/);
  says(changed((s) => { s.goal.fr = 'Deux  espaces'; }), /^goal: spaces to remove/);
  says(changed((s) => { s.scenes[0].text[0].fr = 'mot '.repeat(31).trim(); }), /^cour\.text\.0: 31 words in fr, 30 at most/);
  says(changed((s) => { s.scenes[0].text = [1, 2, 3].map(() => both('mot '.repeat(21).trim())); }), /^cour: 63 words in fr, 60 at most for a page/);
  says(changed((s) => { s.scenes[0].text[0].when = ['cle']; }), /^cour: a player can find it without any text/);
  says(changed((_s, yard) => { yard.steps[1].hints = hints.slice(1); }), /^porte: a puzzle needs three hints/);
  assert.equal(words('« Oh ! » dit l’oie, à 8 heures…'), 6);
});

test('ids are declared once and links lead somewhere', () => {
  says(changed((s) => { s.scenes[1].id = 'pot'; }), /"pot" names both a scene and a step/);
  says(changed((_s, yard) => { yard.steps[1].to = 'nulle-part'; }), /porte: "nulle-part" is not a scene/);
  says(changed((_s, yard) => { yard.steps[1].uses = ['pot']; }), /porte: "pot" is not a thing to use/);
});

test('a fact that nothing reads is reported, unless it is decor', () => {
  const lost = (more: Loose) => changed((s, yard) => {
    s.facts.caillou = { type: 'thing', name: both('Un caillou'), text: both('Il est rond.'), ...more };
    yard.steps.push({ id: 'ramasser', label: both('Ramasser'), gives: ['caillou'] });
  });
  assert.match(lost({}).warnings.join(), /caillou: nothing reads it/);
  assert.deepEqual(lost({ decor: true }).warnings, []);
});

test('two choices may not be the same choice', () => {
  const twins = (remember: boolean) => changed((s, yard) => {
    s.kind = 'story';
    yard.steps.pop();
    s.facts.cle.decor = true;
    s.facts.gentil = { type: 'memory' };
    yard.steps.push({ id: 'saluer', label: both('Saluer'), gives: ['gentil'], to: 'jardin' });
    yard.steps.push({ id: 'courir', label: both('Courir'), to: 'jardin' });
    if (remember) s.scenes[1].text.push({ ...both('Merci !'), when: ['gentil'] });
  });
  says(twins(false), /same page, and nothing remembers the choice/);
  assert.deepEqual(twins(true).errors, []);
});

test('two screens: what the other needs has a sign of its own, and each side has a puzzle', () => {
  const pair = (change: (s: Loose, yard: Loose, well: Loose) => void) => changed((s, yard) => {
    s.players = '1-2';
    s.roles = [{ id: 'nord', name: both('Nord'), text: both('Au nord.') }, { id: 'sud', name: both('Sud'), text: both('Au sud.') }];
    yard.role = 'nord';
    yard.steps[0].sign = 'key';
    yard.steps[1].sign = 'star';
    s.scenes.push({
      id: 'puits',
      chapter: 'dedans',
      role: 'sud',
      name: both('Le puits'),
      text: [both('Un puits.')],
      steps: [{ id: 'seau', label: both('Le seau'), uses: ['cle'], wrong: both('Non.'), hints, reply: [both('Plouf.')] }],
    });
    change(s, yard, s.scenes[2]);
  });
  assert.deepEqual(pair(() => {}).errors, []);
  says(pair((_s, yard) => { delete yard.steps[0].sign; }), /^pot: needs a sign, the other player depends on cle/);
  says(pair((_s, yard) => { yard.steps[0].sign = 'star'; }), /two steps have the same sign/);
  says(pair((_s, _yard, well) => { delete well.steps[0].uses; }), /the role "sud" has no puzzle/);
});

test('the answers of a choice exclude each other, and none of them opens or closes a way', () => {
  const ask = (more: (s: Loose, yard: Loose, answers: Loose[]) => void = () => {}) => changed((s, yard) => {
    s.facts.franc = { type: 'memory' };
    const answer = (id: string, body?: Loose) => ({ id, choice: 'peur', label: both(id), reply: [both('Bien.')], ...body });
    yard.steps.push(answer('dire-oui', { gives: ['franc'] }), answer('dire-non'));
    s.scenes[1].text.push({ ...both('Tu l’as dit.'), when: ['franc'] });
    more(s, yard, yard.steps.slice(-2));
  });
  assert.deepEqual([ask().errors, ask().warnings], [[], []]);
  says(ask((_s, yard) => { yard.steps[1].needs = ['franc']; }), /^peur: "franc" opens a way for one answer and not for the other/);
  assert.deepEqual(ask((_s, yard) => { yard.steps[1].needs = [{ count: 1, of: ['dire-oui', 'dire-non'] }]; }).errors, []);
  assert.deepEqual(ask((_s, yard, [, no]) => { yard.steps[1].needs = ['franc']; no.gives = ['franc']; }).errors, []);
  says(ask((_s, _yard, [yes]) => { yes.needs = ['pot']; }), /^peur: the answers of a choice are offered together/);
  says(ask((_s, _yard, [yes]) => { yes.to = 'jardin'; }), /^peur: an answer is only said/);
  says(ask((_s, yard) => { yard.steps.pop(); }), /^peur: a choice has two answers at least/);
  // Nobody gives both answers, so the page never shows both paragraphs.
  const long = (first: number, second: number) => ask((s) => {
    s.scenes[1].text = [both('Dehors !'), { ...both('mot '.repeat(first).trim()), when: ['dire-oui'] }, { ...both('mot '.repeat(second).trim()), when: ['dire-non'] }];
    s.facts.franc.decor = true;
  });
  assert.equal(long(30, 25).facts.longestPage, 31);
});

test('people and quests: something to say at any time, and an end', () => {
  const village = (more: (s: Loose, yard: Loose) => void = () => {}) => changed((s, yard) => {
    s.people = [{ id: 'zoe', name: both('Zoé'), text: both('Elle attend.'), says: [both('Bonjour.'), { ...both('Tu as la clé !'), when: ['cle'] }] }];
    s.quests = [{ id: 'quete', name: both('La clé'), text: both('Elle est cachée.'), done: ['cle'] }];
    yard.steps[0].with = 'zoe';
    more(s, yard);
  });
  assert.deepEqual([village().errors, village().warnings], [[], []]);
  says(village((s) => { delete s.people[0].says[1].en; }), /^zoe\.says\.1: no text in en/);
  says(village((s) => { s.people[0].says.shift(); }), /^zoe: the first thing that a person says has no condition/);
  says(village((s) => { s.quests[0].done = ['porte', 'rien']; }), /^quete: "rien" is not a fact/);
  says(village((s) => { s.facts.or = { type: 'memory' }; s.quests[0].done = ['or']; }), /^quete: this quest never ends/);
  says(village((_s, yard) => { yard.steps[0].with = 'cle'; }), /^pot: "cle" is not a person/);
});

test('the places of an adventure have a room and may have hints', () => {
  const adventure = (more: (yard: Loose, s: Loose) => void = () => {}) => changed((s, yard) => { s.kind = 'adventure'; yard.room = 'cour'; yard.hints = hints; more(yard, s); });
  assert.deepEqual(adventure().errors, []);
  says(adventure((yard) => { delete yard.room; }), /^cour: the places of an adventure have a room/);
  says(adventure((_yard, s) => { s.kind = 'escape'; }), /^cour: the places of an adventure have a room/);
  says(adventure((yard) => { yard.hints = hints.slice(1); }), /^cour: three hints, or none/);
  says(adventure((yard) => { yard.closed = { N: { fr: 'Fermé.' } }; }), /^cour\.closed\.N: no text in en/);
});

test('hints that nobody could ask for are refused', () => {
  says(changed((_s, yard) => { yard.hints = hints; }), /^cour: the help has the hints of the steps/);
  says(changed((_s, yard) => { yard.steps[0].hints = hints.slice(1); }), /^pot: a puzzle needs three hints/);
  assert.deepEqual(changed((_s, yard) => { yard.steps[0].hints = hints; }).errors, []);
});

test('one screen: two roles can share every place and each hold a part of the clues', () => {
  const pair = (change: (s: Loose) => void) => changed((s, yard) => {
    s.players = '1-2';
    s.roles = [{ id: 'oreille', name: both('L’Oreille'), text: both('Tu écoutes.') }, { id: 'oeil', name: both('L’Œil'), text: both('Tu regardes.') }];
    s.facts.dit = { ...clue('« Plus que un. »'), role: 'oreille' };
    s.facts.vu = { ...clue('Moins que trois.'), role: 'oeil' };
    yard.steps[0].gives = ['cle', 'dit', 'vu'];
    Object.assign(yard.steps[1], { ask: question({ from: ['dit', 'vu'], rules: [
      { clues: ['dit'], not: { nombre: ['1'] }, text: both('Plus que un.') }, { clues: ['vu'], not: { nombre: ['3'] }, text: both('Moins que trois.') }] }) });
    change(s);
  });
  const { errors, facts } = pair(() => {});
  assert.deepEqual([errors, facts.shared], [[], ['porte']]);
  says(pair((s) => { delete s.facts.vu.role; }), /the role "oeil" holds no clue/);
});

test('only a clue can be heard', () => {
  says(changed((s) => { s.facts.cle.sound = 'clic'; }), /cle: only a clue can be heard/);
});

test('a story is measured', () => {
  const story = changed((s) => {
    const page = (id: string, ...steps: string[]) => ({ id, chapter: 'dehors', text: [both('Un deux trois.')], steps: steps.map((to) => ({ id: `${id}-${to}`, label: both(to), to })) });
    s.kind = 'story';
    s.facts = {};
    s.start = 'un';
    s.scenes = [page('un', 'gauche', 'droite'), page('gauche', 'pont'), page('droite', 'detour'), page('detour', 'pont'), page('pont', 'fin'),
      { id: 'fin', chapter: 'dehors', name: both('Fin'), text: [both('Fin.')], ending: 'success' }];
  });
  assert.deepEqual(story.errors, []);
  const { paths, short, long, shared, loop } = story.facts.story!;
  assert.deepEqual([paths, short!.pages, long!.pages, shared, loop], [2, 4, 5, ['pont'], false]);
});

// The reasoning of the check, against a machine that plays every order of every step.

/** Numbers that are the same at each run. */
function dice(seed: number) {
  let state = seed;
  return (sides: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % sides;
  };
}

function randomScenario(roll: (sides: number) => number) {
  const names = ['a', 'b', 'c', 'd', 'e'];
  const some = (most: number) => names.filter(() => roll(names.length) < most);
  const scenario = tiny();
  scenario.facts = Object.fromEntries(names.map((id) => [id, clue(id)]));
  const zones = 2 + roll(2);
  const last = `zone-${zones}`;
  scenario.chapters.push(...Array.from({ length: zones }, (_, at) => ({ id: `chapitre-${at}`, title: both('Un'), roam: true })));
  scenario.scenes = Array.from({ length: zones }, (_, at) => {
    const needs: Loose[] = roll(3) === 0 ? [{ count: 2, of: names.slice(roll(3)).slice(0, 2 + roll(2)) }] : some(1);
    const steps: Loose[] = Array.from({ length: 2 + roll(3) }, (__, index) => {
      const ask = roll(4) === 0 ? { ask: question({ from: [names[roll(5)]] }), hints, wrong: both('Non.') } : {};
      return { id: `pas-${at}-${index}`, label: both('Pas'), needs: some(1), gives: some(1), reply: [both('Oui.')], ...ask };
    });
    if (roll(3) === 0) { // two answers that exclude each other
      const [one, two] = steps;
      for (const step of [one, two]) Object.assign(step, { choice: `choix-${at}`, needs: one.needs, ask: undefined });
      if (roll(2) === 0) two.gives = one.gives;
      if (roll(2) === 0) needs.push({ count: 1, of: [one.id, two.id] });
    }
    steps.push({ id: `sortie-${at}`, label: both('Sortie'), needs, to: `zone-${at + 1}` });
    if (at > 0 && roll(3) === 0) steps.push({ id: `raccourci-${at}`, label: both('Raccourci'), needs: some(1), to: last });
    const text = [{ ...both('Un lieu.'), when: some(1) }, { ...both('Un autre.'), unless: some(1) }];
    return { id: `zone-${at}`, chapter: `chapitre-${at}`, name: both('Lieu'), text, steps };
  });
  scenario.scenes.push({ id: last, chapter: 'dehors', name: both('Fin'), text: [both('Fin.')], ending: 'success' });
  scenario.start = 'zone-0';
  return scenario;
}

/**
 * Plays every order, with lucky guesses or not.
 * - `trapped`: some state has no fair way to the end any more.
 * - `silent`: the scenes that some state shows without any text.
 */
interface At { at: string; truths: Set<string> }
function playAll(scenario: Loose) {
  const scenes = new Map<string, Loose>(scenario.scenes.map((scene: Loose) => [scene.id, scene]));
  const answered = (steps: Loose[], { choice }: Loose, truths: Set<string>) => choice && steps.some((step) => step.choice === choice && truths.has(step.id));
  const moves = ({ at, truths }: At, guess: boolean): At[] => (scenes.get(at).steps ?? [])
    .filter((step: Loose, _: number, steps: Loose[]) => !truths.has(step.id) && !answered(steps, step, truths) && holds(step.needs, truths) && (guess || holds(step.ask?.from, truths)))
    .map((step: Loose) => ({ at: step.to ?? at, truths: new Set([...truths, step.id, ...(step.gives ?? []), ...(step.to ? [step.to] : [])]) }));
  const key = ({ at, truths }: At) => `${at} ${[...truths].sort().join(' ')}`;
  const walk = (from: At, guess: boolean) => {
    const seen = new Map([[key(from), from]]);
    for (const state of seen.values()) for (const next of moves(state, guess)) if (!seen.has(key(next))) seen.set(key(next), next);
    return [...seen.values()];
  };
  const start: At = { at: scenario.start, truths: new Set([scenario.start]) };
  const fair = new Map<string, boolean>();
  const finishes = (state: At): boolean => {
    if (!fair.has(key(state))) fair.set(key(state), scenes.get(state.at).ending !== undefined || moves(state, false).some(finishes));
    return fair.get(key(state))!;
  };
  const states = walk(start, true);
  const says = (scene: Loose, truths: Set<string>) => scene.text.some((paragraph: Loose) => holds(paragraph.when, truths) && !(paragraph.unless && holds(paragraph.unless, truths)));
  return {
    trapped: states.some((state) => !finishes(state)),
    silent: scenario.scenes.filter((scene: Loose) => states.some(({ at, truths }) => at === scene.id && !says(scene, truths))).map((scene: Loose) => scene.id),
  };
}

test('the proof agrees with a machine that plays every order of every step', () => {
  const verdicts = { trapped: 0, free: 0, silent: 0, choices: 0, unfair: 0 };
  for (let seed = 1; seed <= 3000; seed += 1) {
    const scenario = randomScenario(dice(seed));
    const { errors } = check(scenario);
    if (errors.some((text) => /for one answer and not for the other/.test(text))) {
      verdicts.unfair += 1; // refused before any proof
      continue;
    }
    if (scenario.scenes.some((scene: Loose) => scene.steps?.some((step: Loose) => step.choice))) verdicts.choices += 1;
    const dead = errors.some((text) => /dead end/.test(text));
    const silent = errors.flatMap((text) => text.match(/^(.+): a player can find it without any text/)?.[1] ?? []);
    assert.deepEqual({ trapped: dead, silent }, playAll(scenario), `seed ${seed}`);
    verdicts[dead ? 'trapped' : 'free'] += 1;
    verdicts.silent += silent.length;
  }
  assert.ok(Math.min(...Object.values(verdicts)) > 200, `every verdict is tried: ${JSON.stringify(verdicts)}`);
});
