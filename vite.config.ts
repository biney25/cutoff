import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `vite build --mode hosted` makes the static guest build for AWS Amplify (see docs/AWS-SETUP.md).
export default defineConfig(({ mode }) => ({
  root: 'apps/web',
  plugins: [react()],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'clock', test: /node_modules[\\/](?:@js-temporal|jsbi)[\\/]/ },
            { name: 'schemas', test: /node_modules[\\/]zod[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    fs: {
      allow: ['apps/web', 'apps/api/access.cedar', 'apps/api/access.cedarschema', 'packages', 'node_modules'],
    },
  },
  define: mode === 'hosted' ? { 'import.meta.env.VITE_HOSTED': JSON.stringify('1') } : {},
}))
