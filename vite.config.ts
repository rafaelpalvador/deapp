import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { packsPlugin } from './scripts/vite-plugin-packs';

export default defineConfig({
  // caminhos relativos: o mesmo build serve para o navegador e para o APK (Capacitor)
  base: './',
  plugins: [react(), tailwindcss(), packsPlugin()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // os testes que compilam e lintam o pacote inteiro passam de 5 s em máquina carregada
    testTimeout: 20000,
  },
});
