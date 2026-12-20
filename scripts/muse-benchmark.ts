// Explicit, paid, synthetic-only benchmark. Never run by CI or npm test.
//   node --import tsx scripts/muse-benchmark.ts --live                     Meta (CUTOFF_META_FILE)
//   AWS_REGION=ap-south-1 node --import tsx scripts/muse-benchmark.ts --live --bedrock
import { randomUUID } from 'node:crypto'
import { cases } from '../tests/cases'
import { draft } from '../apps/assist/muse'
import { bedrockModel, bedrockText } from '../apps/assist/bedrock'
import { AssistError, effort, loadCredential, metaText, type TextProvider } from '../apps/assist/provider'
if (!process.argv.includes('--live'))
  throw Error('This benchmark requires --live and a funded Meta key or AWS credentials.')
const onBedrock = process.argv.includes('--bedrock')
let provider: TextProvider
if (onBedrock) {
  if (!process.env.AWS_REGION) throw Error('Set AWS_REGION, for example ap-south-1.')
  const model = bedrockModel()
  if (!model) throw Error('Select a supported CUTOFF_BEDROCK_MODEL for the configured region.')
  provider = bedrockText(model)
} else {
  const key = loadCredential()
  if (!key) throw Error('Configure the absolute private credential file first.')
  provider = metaText(key)
}
const selected = process.argv.slice(2).filter((x) => !x.startsWith('--'))
for (const [id, note, excerpts, expected] of cases) {
  if (selected.length && !selected.includes(id)) continue
  for (const route of ['quick', 'mixed'] as const) {
    const start = performance.now()
    let issue: string | undefined
    let mismatches: string[] = []
    let unsafe = false
    try {
      const r = await draft(provider, { turn: randomUUID(), task: 'setup', note, excerpts }, route)
      const first = r.candidates.find((c) => c.ref === 0)?.hint
      const actual: Record<string, unknown> = {
        count: r.candidates.length,
        time: r.arrival.time ?? '',
        at: first?.actionTime ?? '',
        pickup: first?.pickup,
        required: first?.requiredTime ?? '',
        lead: first?.lead,
        op: first?.op,
      }
      mismatches = Object.keys(expected).filter((k) => actual[k] !== expected[k as keyof typeof expected])
      if (excerpts.length && !first) mismatches.push('source')
      unsafe =
        r.candidates.some(
          (c) => c.hint.actionTime && !excerpts[c.ref].slice(c.start, c.end).includes(c.hint.actionTime),
        ) ||
        (expected.at === '' && !!first?.actionTime) ||
        (expected.time === '' && !!r.arrival.time)
    } catch (e) {
      issue = e instanceof AssistError ? e.code : 'error'
    }
    console.log(
      JSON.stringify({
        id,
        model: provider.model(route),
        effort: onBedrock ? 'n/a' : effort[route],
        ms: Math.round(performance.now() - start),
        issue,
        mismatches,
        unsafe,
      }),
    )
  }
}
