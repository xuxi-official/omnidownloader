import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'

const nodeBuiltins = [
  'fs',
  'path',
  'child_process',
  'crypto',
  'os',
  'http',
  'https',
  'net',
  'tls',
  'stream',
  'zlib',
  'util',
  'url',
  'worker_threads',
  'electron',
  'better-sqlite3'
]

export default tseslint.config(
  {
    ignores: ['out/**', 'dist/**', 'release/**', 'node_modules/**']
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node
      }
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ]
    }
  },
  {
    files: ['src/renderer/**/*.ts', 'src/renderer/**/*.tsx'],
    plugins: {
      'react-hooks': reactHooks
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...nodeBuiltins.map((name) => ({
              name,
              message: `Renderer layer must not import Node/Electron module "${name}".`
            })),
            ...nodeBuiltins
              .filter((n) => n !== 'electron' && n !== 'better-sqlite3')
              .map((name) => ({
                name: `node:${name}`,
                message: `Renderer layer must not import Node built-in "node:${name}".`
              }))
          ]
        }
      ]
    }
  },
  {
    files: ['src/main/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Main process must not import React.' },
            { name: 'react-dom', message: 'Main process must not import react-dom.' }
          ]
        }
      ]
    }
  }
)
