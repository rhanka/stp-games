import { expect, it } from 'vitest';
import { withoutComments } from './sheets';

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

it('never joins two words, nor makes two of one', () => {
  expect(withoutComments('.a { margin: 1px /* x */ 2px }')).toBe('.a { margin: 1px  2px }');
  expect(withoutComments('.a/* x */.b { margin: 1px/* x */2px }')).toBe('.a/* x */.b { margin: 1px/* x */2px }');
});
