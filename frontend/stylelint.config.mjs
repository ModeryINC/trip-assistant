// Stylelint config (webcraft base, adapted to Tailwind v4 CSS-first config).
// The 4px rule is enforced by scripts/check-grid.mjs (stylelint has no modulo rule);
// here we stop raw values that bypass the tokens.

// Keyword easings are banned, but tokens such as var(--ease-spring) and linear(...)
// curves pass. Constant-speed loops (spinners) use var(--ease-constant).
const rawEasing = [
  '/(?<![-\\w])ease(-in|-out|-in-out)?(?![-\\w])/',
  '/(?<![-\\w])linear(?![-\\w(])/',
];

/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-standard'],
  rules: {
    // Vue SFC: :deep() reaches a child component from scoped styles
    'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['deep'] }],
    // colors only through tokens (custom properties); raw values allowed in the tokens file
    'color-no-hex': true,
    'color-named': 'never',
    // durations/easings through tokens
    'declaration-property-value-disallowed-list': {
      '/^transition/': rawEasing,
      '/^animation/': rawEasing,
    },
    'unit-allowed-list': [
      'px',
      'rem',
      'em',
      'ex',
      'ch',
      'lh',
      'rlh',
      '%',
      'fr',
      'ms',
      's',
      'deg',
      'turn',
      'rad',
      'x',
      'dppx',
      'dpi',
      'vw',
      'vh',
      'vi',
      'vb',
      'vmin',
      'vmax',
      'dvw',
      'dvh',
      'dvi',
      'dvb',
      'svw',
      'svh',
      'svi',
      'svb',
      'lvw',
      'lvh',
      'lvi',
      'lvb',
      'cqw',
      'cqh',
      'cqi',
      'cqb',
      'cqmin',
      'cqmax',
    ],
    // kebab-case or BEM (block__element--modifier)
    'selector-class-pattern': [
      '^[a-z][a-z0-9]*(-[a-z0-9]+)*(__[a-z0-9]+(-[a-z0-9]+)*)?(--[a-z0-9]+(-[a-z0-9]+)*)?$',
      { message: 'Use kebab-case or BEM class names (block__element--modifier)' },
    ],
    'selector-max-id': 0,
    'declaration-no-important': [true, { severity: 'warning' }],
    'no-descending-specificity': null,

    // Tailwind v4: @import by string, its at-rules, theme keys like --text-md--line-height
    // and namespace resets like --color-*
    'import-notation': 'string',
    'at-rule-no-unknown': [
      true,
      {
        ignoreAtRules: [
          'theme',
          'source',
          'utility',
          'variant',
          'custom-variant',
          'apply',
          'reference',
        ],
      },
    ],
    'custom-property-pattern': [
      '^[a-z][a-z0-9]*(-{1,2}[a-z0-9]+)*(-\\*)?$',
      { message: 'Use kebab-case custom properties' },
    ],
  },
  overrides: [
    {
      files: ['**/variables.css'],
      rules: {
        'color-no-hex': null,
        'color-named': null,
        'custom-property-empty-line-before': null,
      },
    },
    { files: ['**/*.{vue,svelte,astro,html}'], customSyntax: 'postcss-html' },
    { files: ['**/index.css'], rules: { 'declaration-no-important': null } },
  ],
};
