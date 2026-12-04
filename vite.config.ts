/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Vitest no procesa CSS en las pruebas (lo reemplaza por ""). Única excepción: la
    // lectura "?raw" de src/index.css que usa la prueba de contraste de la paleta.
    css: { include: [/\/src\/index\.css\?raw$/] },
    // Cobertura de las reglas de negocio (npm run test:cobertura).
    coverage: {
      provider: 'v8',
      include: ['src/domain/**/*.ts'],
      exclude: ['src/domain/**/*.test.ts', 'src/domain/__legacy__/**'],
      // skipFull: false para listar también los archivos con 100 %.
      reporter: [['text', { skipFull: false }]],
    },
  },
})
