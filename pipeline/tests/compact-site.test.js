import test from 'node:test';
import assert from 'node:assert/strict';
import { compactHtml, compactJson } from '../../scripts/compact-site.mjs';

test('removes indentation between tags and keeps a separator', () => {
  assert.equal(compactHtml('<ul>\n  <li>a</li>\n\n  <li>b c</li>\n</ul>'), '<ul>\n<li>a</li>\n<li>b c</li>\n</ul>');
});

test('keeps script and style content unchanged', () => {
  const script = '<script>\n  const text = `a\n    b`;\n</script>';
  const style = '<style>\n  p { margin: 0 }\n</style>';
  assert.equal(compactHtml(`<head>\n  ${script}\n  ${style}\n</head>`), `<head>\n${script}\n${style}\n</head>`);
});

test('keeps pages with preformatted text unchanged', () => {
  const page = '<div>\n  <pre>\n    a\n  </pre>\n</div>';
  assert.equal(compactHtml(page), page);
});

test('keeps JSON values unchanged', () => {
  const value = { title: 'Łódź  \n', price: 1.5, plots: [null, true] };
  assert.deepEqual(JSON.parse(compactJson(JSON.stringify(value, null, 2))), value);
});
