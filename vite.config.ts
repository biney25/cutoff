import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: 'apps/web',
  plugins: [react()],
  build: { outDir: '../../dist', emptyOutDir: true, target: 'es2022' },
  server: { host: '127.0.0.1', fs: { allow: ['apps/web', 'packages', 'node_modules'] } },
})
