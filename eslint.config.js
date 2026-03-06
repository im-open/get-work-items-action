// ESLint flat config (eslint.config.js) - required by ESLint 9+
// Replaces the legacy .eslintrc.js + .eslintignore format
const tsPlugin = require('@typescript-eslint/eslint-plugin');
const tsParser = require('@typescript-eslint/parser');
const eslintJs = require('@eslint/js');
const prettierRecommended = require('eslint-plugin-prettier/recommended');
const jestPlugin = require('eslint-plugin-jest');
const globals = require('globals');

module.exports = [
  // Global ignores (replaces .eslintignore)
  {
    ignores: ['dist/**', 'babel.config.js', 'jest.config.js', 'jest-setup.js', 'eslint.config.js']
  },

  // Base JS recommended rules
  eslintJs.configs.recommended,

  // TypeScript recommended with type checking
  ...tsPlugin.configs['flat/recommended-type-checked'],

  // Prettier (includes eslint-config-prettier and eslint-plugin-prettier)
  prettierRecommended,

  // Project-specific configuration
  {
    languageOptions: {
      globals: {
        ...globals.node
      },
      parserOptions: {
        project: ['./tsconfig.json'],
        tsconfigRootDir: __dirname
      }
    },
    rules: {
      'consistent-return': 'off',
      'no-undef': ['error', { typeof: true }],
      '@typescript-eslint/restrict-template-expressions': 'off'
    }
  },

  // Override for JS files - disable type-aware linting
  {
    files: ['**/*.js'],
    ...tsPlugin.configs['flat/disable-type-checked'],
    rules: {
      ...tsPlugin.configs['flat/disable-type-checked'].rules,
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off'
    }
  },

  // Override for test files
  {
    files: ['**/?(*.)+(test)?(s).[jt]s'],
    plugins: {
      jest: jestPlugin
    },
    languageOptions: {
      globals: {
        ...jestPlugin.configs['flat/recommended'].languageOptions.globals
      }
    },
    rules: {
      ...jestPlugin.configs['flat/recommended'].rules,
      ...jestPlugin.configs['flat/style'].rules,
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/unbound-method': 'off'
    }
  },

  // Override for TypeScript test files - unbound-method requires type info
  {
    files: ['**/?(*.)+(test)?(s).ts'],
    rules: {
      'jest/unbound-method': 'error'
    }
  }
];
