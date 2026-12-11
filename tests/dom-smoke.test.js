const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('index.html references external CSS and JS files with no inline style or engine script', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  const expectedCss = [
    'css/base.css',
    'css/cpu.css',
    'css/proc.css',
    'css/responsive.css'
  ];
  for (const href of expectedCss) {
    assert.ok(html.includes(`href="${href}"`), `Missing stylesheet link: ${href}`);
    assert.ok(fs.existsSync(path.join(ROOT, href)), `Missing CSS file on disk: ${href}`);
  }

  const expectedJs = [
    'js/shell.js',
    'js/cpu-engine.js',
    'js/cpu-ui.js',
    'js/proc-examples.js',
    'js/proc-engine.js',
    'js/proc-ui.js'
  ];
  for (const src of expectedJs) {
    assert.ok(html.includes(`src="${src}"`), `Missing script tag: ${src}`);
    assert.ok(fs.existsSync(path.join(ROOT, src)), `Missing JS file on disk: ${src}`);
  }

  assert.equal(/<style[\s>]/i.test(html), false, 'index.html should not contain inline <style> blocks');
  assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, 'index.html should not contain inline <script> blocks');
});

test('all 11 Process API example programs compile cleanly with proc-engine', () => {
  const examples = require('../js/proc-examples.js');
  const { lex, parse, gen } = require('../js/proc-engine.js');

  assert.equal(examples.length, 11);
  for (const ex of examples) {
    assert.ok(ex.name && ex.src);
    const code = gen(parse(lex(ex.src)));
    assert.ok(Array.isArray(code) && code.length > 0, `Failed to compile example: ${ex.name}`);
  }
});

test('all CSS files are non-empty and responsive.css contains mobile breakpoints', () => {
  for (const file of ['css/base.css', 'css/cpu.css', 'css/proc.css', 'css/responsive.css']) {
    const content = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.ok(content.trim().length > 100, `${file} should not be empty`);
  }
  const resp = fs.readFileSync(path.join(ROOT, 'css/responsive.css'), 'utf8');
  assert.ok(resp.includes('@media (max-width: 720px)'));
  assert.ok(resp.includes('@media (max-width: 640px)'));
});
