import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const keepOut = (...patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });
const PIXI = { group: ['pixi.js', 'pixi.js/**'], message: 'Only src/render and src/themes draw with Pixi.' };
/** The registry, src/themes/prints.ts, loads themes on demand; an ordinary import would load them all. */
const ONE_THEME = {
  group: ['**/themes/linocut', '**/themes/linocut/**', '**/themes/chart', '**/themes/chart/**', './linocut', './linocut/**', './chart', './chart/**'],
  message: 'Nothing outside a theme may depend on that theme. Go through src/themes/prints.ts.',
};
const WRITERS = {
  group: ['**/app/controller', '**/app/save', '**/app/dresser', '**/audio/**'],
  message: 'Themes only draw: they read the session and view.',
};

export default tseslint.config(
  {
    ignores: ['dist', 'node_modules', 'spikes', '.claude', '*.config.js', '*.config.ts'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // Allow intentionally-unused names prefixed with _ (e.g. draw(_state, _t)
      // on placeholder layers whose signature is fixed by the renderer contract).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // THE ARCHITECTURE BOUNDARY (inviolable): see CLAUDE.md. For each file only the last
  // block that matches it counts, so each one lists everything that is out of bounds there.
  {
    files: ['src/**/*.ts'],
    rules: keepOut(PIXI, ONE_THEME),
  },
  {
    files: ['src/render/**/*.ts'],
    rules: keepOut(ONE_THEME),
  },
  {
    files: ['src/themes/*.ts'],
    rules: keepOut(WRITERS, ONE_THEME),
  },
  {
    files: ['src/themes/linocut/**/*.ts'],
    rules: keepOut(WRITERS, { group: ['**/chart/**'], message: 'Themes do not share art. What both need belongs in src/render or src/ui.' }),
  },
  {
    files: ['src/themes/chart/**/*.ts'],
    rules: keepOut(WRITERS, { group: ['**/linocut/**'], message: 'Themes do not share art. What both need belongs in src/render or src/ui.' }),
  },
  {
    files: ['src/game/**/*.ts'],
    rules: keepOut(PIXI, {
      group: ['**/app/**', '**/audio/**', '**/render/**', '**/themes/**', '**/ui/**'],
      message: 'src/game is the simulation: it knows nothing of what reads it.',
    }),
  },
);
