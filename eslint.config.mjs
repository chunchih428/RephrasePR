import {defineConfig, globalIgnores} from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTypeScript from 'eslint-config-next/typescript'

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    files: ['ops/next-lint-glob/index.cjs'],
    rules: {'@typescript-eslint/no-require-imports': 'off'},
  },
  globalIgnores(['.next/**', 'src/generated/**', 'coverage/**']),
])
