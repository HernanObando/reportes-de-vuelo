import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'
import { readdirSync } from 'node:fs'

// Regla de capas (ADR-0001). Módulos = carpetas de src/features.
const MODULOS = readdirSync(new URL('./src/features', import.meta.url), { withFileTypes: true })
  .filter((entrada) => entrada.isDirectory())
  .map((entrada) => entrada.name)

const SOLO_INDEX_DE_OTRO_MODULO = {
  regex: '^@/features/[^/]+/',
  caseSensitive: true,
  message:
    'Un módulo se usa solo por su index.ts: importa desde "@/features/<módulo>". Dentro del mismo módulo usa rutas relativas.',
}

const SIN_RELATIVAS_A_OTRO_MODULO = {
  regex: `^(\\.\\./)+(${MODULOS.join('|')})/`,
  caseSensitive: true,
  message:
    'No entres al interior de otro módulo con rutas relativas: importa desde "@/features/<módulo>".',
}

const COMPONENTES_SIN_LIB = {
  regex: '^(@/|\\.{1,2}/)(.*/)?lib(/|$)',
  caseSensitive: true,
  message:
    'Los componentes no usan src/lib: pasa por un hook del módulo (components → hooks → services → lib).',
}

const COMPONENTES_SIN_SERVICES = {
  regex: '^(@/|\\.{1,2}/)(.*/)?services(/|$)',
  caseSensitive: true,
  message:
    'Los componentes no usan services: pasa por un hook del módulo (components → hooks → services → lib).',
}

const HOOKS_SIN_LIB = {
  regex: '^(@/|\\.{1,2}/)(.*/)?lib(/|$)',
  caseSensitive: true,
  message:
    'Los hooks no usan src/lib directamente: pasa por services/ del módulo (components → hooks → services → lib).',
}

// Cualquier paquete de React: "react*" (react, react-dom, react-hook-form…) y "@tanstack/react-*".
const DOMAIN_SIN_REACT = {
  regex: '^(react[^/]*|@tanstack/react-[^/]*)(/|$)',
  caseSensitive: true,
  message:
    'src/domain son reglas puras: no importa paquetes de React (react*, @tanstack/react-*, react-hook-form).',
}

const DOMAIN_SIN_CAPAS_DEL_PROYECTO = {
  regex: '^(@/|(\\.\\./)+)(features|lib|app|shared)(/|$)',
  caseSensitive: true,
  message:
    'src/domain no depende de nada del proyecto: no importa src/features, src/lib, src/app ni src/shared.',
}

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  // En flat config la última coincidencia reemplaza las opciones de la regla:
  // cada bloque repite los patrones del anterior y agrega los suyos.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [SOLO_INDEX_DE_OTRO_MODULO] }],
    },
  },
  {
    // DOMAIN_SIN_CAPAS_DEL_PROYECTO ya prohíbe todo src/features, por eso no repite SOLO_INDEX.
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [DOMAIN_SIN_REACT, DOMAIN_SIN_CAPAS_DEL_PROYECTO] },
      ],
    },
  },
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [SOLO_INDEX_DE_OTRO_MODULO, SIN_RELATIVAS_A_OTRO_MODULO] },
      ],
    },
  },
  {
    files: ['src/features/*/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [SOLO_INDEX_DE_OTRO_MODULO, SIN_RELATIVAS_A_OTRO_MODULO, HOOKS_SIN_LIB] },
      ],
    },
  },
  {
    files: ['src/features/*/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            SOLO_INDEX_DE_OTRO_MODULO,
            SIN_RELATIVAS_A_OTRO_MODULO,
            COMPONENTES_SIN_LIB,
            COMPONENTES_SIN_SERVICES,
          ],
        },
      ],
    },
  },
])
