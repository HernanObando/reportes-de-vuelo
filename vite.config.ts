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
  build: {
    rolldownOptions: {
      output: {
        // Las librerías del arranque van en archivos propios (Fase 9.2): el paquete principal queda
        // por debajo de 500 kB y el navegador las conserva en caché cuando solo cambia la app.
        // Solo se nombran estas: las de PDF y Excel siguen descargándose al usarlas.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/,
            },
            { name: 'supabase', test: /node_modules[\\/](@supabase|iceberg-js)[\\/]/ },
          ],
        },
      },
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
