import { expect, it } from 'vitest';
import { compactSheet, withoutComments } from './sheets';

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
