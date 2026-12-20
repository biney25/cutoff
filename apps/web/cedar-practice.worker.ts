import init, { getCedarVersion, isAuthorized, validate } from '@cedar-policy/cedar-wasm/web'
import cedarBinary from '@cedar-policy/cedar-wasm/web/cedar_wasm_bg.wasm?url'
import staticPolicies from '../api/access.cedar?raw'
import schema from '../api/access.cedarschema?raw'
import {
  practiceHandoff,
  type PracticeMove,
  type PracticeReply,
} from '../../packages/domain/practice-handoff'

async function load() {
  await init({ module_or_path: cedarBinary })
  const policies = { staticPolicies }
  const checked = validate({ schema, policies })
  if (checked.type !== 'success' || checked.validationErrors.length) throw Error('Policy validation failed')
  const advance = practiceHandoff((facts) => {
    const outcome = isAuthorized({ ...facts, policies, schema, validateRequest: true })
    if (outcome.type !== 'success' || outcome.response.diagnostics.errors.length)
      throw Error('Practice check unavailable')
    return outcome.response.decision === 'allow'
  })
  return { advance, engine: 'Cedar ' + getCedarVersion() }
}

// Load the runtime only after a visitor opens the exercise. The worker only
// accepts a practice action, never a principal, policy or user-supplied trip.
let engine: ReturnType<typeof load> | undefined
self.onmessage = async ({ data }: MessageEvent<PracticeMove>) => {
  try {
    engine ??= load()
    const runtime = await engine
    self.postMessage({ state: runtime.advance(data), engine: runtime.engine } satisfies PracticeReply)
  } catch {
    self.postMessage({ error: true } satisfies PracticeReply)
  }
}
