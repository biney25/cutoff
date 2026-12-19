// Finishes the static hosted build in dist/ (run by `npm run build:hosted`).
// Each fixed app route gets its own copy of index.html, so direct links such as /sample
// work on any static host, including AWS Amplify, without a rewrite rule. amplify.jsonc
// also asks the newer Amplify for single-page-app fallback, and customHttp.yml carries the
// security headers for Amplify Hosting.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Keep in step with the <Route> paths in apps/web/main.tsx.
export const ROUTES = [
  'sample',
  'check',
  'help',
  'privacy',
  'trips',
  'trips/new',
  'account',
  'join',
  'sign-in',
  'create-account',
  'recover',
]
const dist = 'dist'
const shell = join(dist, 'index.html')
if (!existsSync(shell)) throw new Error('Run the hosted Vite build first.')
if (!readFileSync(shell, 'utf8').includes('/assets/')) throw new Error('dist/index.html looks wrong.')
for (const route of ROUTES) {
  mkdirSync(join(dist, route), { recursive: true })
  copyFileSync(shell, join(dist, route, 'index.html'))
}
copyFileSync('customHttp.yml', join(dist, 'customHttp.yml'))
writeFileSync(
  join(dist, 'amplify.jsonc'),
  JSON.stringify({ name: 'cutoff', spa_fallback: '/index.html' }, null, 2) + '\n',
)
console.log(`Hosted build ready in dist/ with ${ROUTES.length} route pages.`)
