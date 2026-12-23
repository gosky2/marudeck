import js from '@eslint/js';
import globals from 'globals';
import fs from 'node:fs';
import vm from 'node:vm';

// Every Korean phrase on the page goes through T() and has an English entry in web/en.js.
const EN = vm.runInNewContext(fs.readFileSync(new URL('web/en.js', import.meta.url), 'utf8') + ';({ ...EN, ...EN_PAGE })');
const KO = /[가-힣]/;
const STORED = /^\[?첨부|^\(첨부만 보냄\)|^\[추가 요청:|^나$|^파일 지움$|^세션이 거둬들임$|^거절$|^\n/; // written into messages, paths or notes, so the same in every language
const english = {
  create(ctx) {
    const need = (node, key) => { if (KO.test(key) && !Object.hasOwn(EN, key)) ctx.report({ node, message: `no English in web/en.js: ${JSON.stringify(key)}` }); };
    const isT = (n) => n?.type === 'Identifier' && n.name === 'T';
    return {
      CallExpression(n) { if (isT(n.callee) && n.arguments[0]?.type === 'Literal') need(n, n.arguments[0].value); },
      TaggedTemplateExpression(n) { if (isT(n.tag)) need(n, n.quasi.quasis.map((q) => q.value.cooked).reduce((a, x, i) => `${a}{${i - 1}}${x}`)); },
      Literal(n) { if (typeof n.value === 'string' && KO.test(n.value) && !STORED.test(n.value) && !isT(n.parent.callee)) ctx.report({ node: n, message: 'wrap Korean page text in T()' }); },
      TemplateLiteral(n) { if (!isT(n.parent.tag) && n.quasis.some((q) => KO.test(q.value.cooked)) && !STORED.test(n.quasis[0].value.cooked)) ctx.report({ node: n, message: 'wrap Korean page text in T`…`' }); },
    };
  },
};

export default [
  { ignores: ['node_modules/', 'data/', '.aihub/', '.claude/'] },
  js.configs.recommended,
  {
    files: ['server/**/*.mjs', 'cli/**/*.mjs', 'test/**/*.mjs', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.node },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }], 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
  {
    files: ['web/**/*.js', 'site/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: globals.browser },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none', varsIgnorePattern: '^(api|reduced)$' }], 'no-empty': ['error', { allowEmptyCatch: true }], 'no-control-regex': 'off' }, // \x00/\x01 are placeholder marks in the markdown renderer
  },
  {
    files: ['web/app.js'],
    plugins: { hub: { rules: { english } } },
    languageOptions: { globals: { T: 'readonly', S: 'readonly', LOCALE: 'readonly' } },
    rules: { 'hub/english': 'error' },
  },
  { files: ['web/en.js', 'web/i18n.js'], rules: { 'no-unused-vars': 'off' } }, // globals for app.js
];
