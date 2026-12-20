import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Regenerate after changing web imports or npm dependencies. Include the full
// license file even when only part of a package is bundled by Vite.
const pending = [
  '@cedar-policy/cedar-wasm',
  '@js-temporal/polyfill',
  '@tanstack/react-query',
  'lucide-react',
  'react',
  'react-dom',
  'react-router-dom',
  'zod',
]
const records = new Map<string, string>()
while (pending.length) {
  const name = pending.shift()!
  if (records.has(name)) continue
  const dir = join('node_modules', name)
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const notices = readdirSync(dir)
    .filter((s) => /^(?:LICENSE|COPYRIGHT|NOTICE)(?:\.\w+)?$/i.test(s))
    .sort()
  const texts = notices.map((file) =>
    readFileSync(join(dir, file), 'utf8')
      .replace(/\r/g, '')
      .replace(/[ \t]+$/gm, '')
      .trim(),
  )
  // The 4.16.0 web package names the license but omits its files. Use the
  // upstream cedar-policy/cedar NOTICE and the bundled Apache license text.
  if (name === '@cedar-policy/cedar-wasm' && pkg.license === 'Apache-2.0' && !texts.length) {
    texts.push(
      'Copyright Cedar Contributors',
      'https://github.com/cedar-policy/cedar',
      readFileSync('apps/web/public/story/Apache-2.0.txt', 'utf8')
        .replace(/\r/g, '')
        .replace(/[ \t]+$/gm, '')
        .trim(),
    )
  }
  if (!texts.length) throw Error('Check attribution for ' + name)
  records.set(
    name,
    [
      name + ' ' + pkg.version + '  /  ' + pkg.license,
      'https://www.npmjs.com/package/' + name,
      ...texts,
    ].join('\n\n'),
  )
  pending.push(...Object.keys(pkg.dependencies ?? {}))
}
const contents =
  [
    'Cutoff browser dependencies\n\nFont licenses are provided separately in /story/NOTICES.txt.',
    ...[...records.keys()].sort().map((k) => records.get(k)),
  ].join('\n\n' + '-'.repeat(72) + '\n\n') + '\n'
const dest = 'apps/web/public/browser-licenses.txt'
if (process.argv.includes('--check')) {
  if (readFileSync(dest, 'utf8').replace(/\r/g, '') !== contents) throw Error('Please refresh ' + dest)
} else writeFileSync(dest, contents)
console.log(records.size + ' browser license records checked.')
