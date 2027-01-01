import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const address = { host: '127.0.0.2', port: 4177, strictPort: true }

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  appType: 'mpa',
  publicDir: false,
  envDir: false,
  envPrefix: 'FIELDBOOK_PUBLIC_',
  plugins: [react()],
  server: address,
  preview: address,
  build: { outDir: 'dist', target: 'safari15.5' },
})
