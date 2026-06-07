import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist', 'node_modules', 'spikes', '*.config.js', '*.config.ts'],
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
  {
    // THE ARCHITECTURE BOUNDARY (inviolable).
    // src/game/** is the renderer-agnostic simulation. It must NEVER import
    // 'pixi.js' (or anything under src/render/). Only src/render/** may touch Pixi.
    files: ['src/game/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'pixi.js',
              message:
                'src/game/** is renderer-agnostic: it must not import pixi.js. Move rendering into src/render/.',
            },
          ],
          patterns: [
            {
              group: ['**/render/**', '**/render'],
              message:
                'src/game/** must not import from src/render/**. The renderer reads GameState; the sim never knows about it.',
            },
          ],
        },
      ],
    },
  },
);
