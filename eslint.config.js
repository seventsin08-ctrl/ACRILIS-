// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'supabase/functions/*'],
  },
  {
    rules: {
      // React Native <Text> does not interpret HTML entities, so apostrophes are fine.
      'react/no-unescaped-entities': 'off',
      // TypeScript already validates namespace members (and understands expo-notifications' re-exports).
      'import/namespace': 'off',
    },
  },
]);
