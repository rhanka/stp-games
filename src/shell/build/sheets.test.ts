import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse, type ChildNode } from 'postcss';
import { expect, it } from 'vitest';
import { compactSheet, withoutComments } from './sheets';
import { keepUsed, readSources } from './variables';

it('takes out the comments and the indentation, and nothing between quotes', () => {
  const sheet = `/* Theme */
.a {
  /* why
     so */
  color: red; /* on the line */

  content: "/* kept */  \\"  /* kept */";
}
.b::after { content: '/* kept */'; }
`;
  expect(withoutComments(sheet)).toBe(`.a {
color: red;
content: "/* kept */  \\"  /* kept */";
}
.b::after { content: '/* kept */'; }`);
});

it('keeps the line breaks of a text between quotes, and is not misled by a quote in a comment', () => {
  const text = `"one \\\n   two\n\n   /* three */"`;
  expect(withoutComments(`.a {\n  content: ${text};\n\n  color: red;\n}`)).toBe(`.a {\ncontent: ${text};\ncolor: red;\n}`);
  expect(withoutComments(`/* it's */\n.a/* it's */.b {\n  /* gone */\n  content: '/* kept */';\n}`)).toBe(`.a/* it's */.b {\ncontent: '/* kept */';\n}`);
});

it('never joins two words, nor makes two of one', () => {
  expect(withoutComments('.a { margin: 1px /* x */ 2px }')).toBe('.a { margin: 1px  2px }');
  expect(withoutComments('.a/* x */.b { margin: 1px/* x */2px }')).toBe('.a/* x */.b { margin: 1px/* x */2px }');
});

it('compacts block boundaries without changing selectors or value whitespace', () => {
  expect(compactSheet('.a :is(.b, .c) {\n  width: calc(30% + 2px);\n  content: "a;\nb";\n}'))
    .toBe('.a :is(.b, .c){width:calc(30% + 2px);content:"a;\nb";}');
});

/** Ignore formatting whitespace outside strings and retain the parsed order and nesting. */
const spaced = (text: string) => text.replace(/"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|\\[^]|\s+/g,
  (token) => /^\s/.test(token) ? ' ' : token).trim();

function rulesOf(nodes: readonly ChildNode[]): unknown[] {
  return nodes.flatMap<unknown>((node) => {
    switch (node.type) {
      case 'comment': return [];
      case 'decl': return [[node.type, node.prop, spaced(node.value), node.important ?? false]];
      case 'rule': return [[node.type, spaced(node.selector), rulesOf(node.nodes)]];
      case 'atrule': return [[node.type, node.name, spaced(node.params), node.nodes && rulesOf(node.nodes)]];
    }
  });
}

it('preserves every parsed rule, declaration and at-rule in the real sheets', async () => {
  const src = fileURLToPath(new URL('../../', import.meta.url));
  const designPath = fileURLToPath(import.meta.resolve('@sentropic/design-system-themes/css/sent-tech.css'));
  const design = readFileSync(designPath, 'utf8');
  const paths = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.css')).sort();
  expect(paths).toContain('shell/theme/games.css');
  const sheets = paths.map((file) => [file, readFileSync(`${src}/${file}`, 'utf8')]);
  sheets.push([designPath, design], [`${designPath} (used variables)`, keepUsed(design, await readSources(src))]);
  for (const [file, sheet] of sheets) {
    expect(rulesOf(parse(compactSheet(sheet), { from: file }).nodes), file).toEqual(rulesOf(parse(sheet, { from: file }).nodes));
  }
});
