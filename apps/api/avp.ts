import { readFileSync } from 'node:fs'
import {
  policySetTextToParts,
  policyToJson,
  policyToText,
  schemaToJsonWithResolvedTypes,
  type EntityJson,
} from '@cedar-policy/cedar-wasm/nodejs'
import type { AttributeValue, IsAuthorizedCommandInput } from '@aws-sdk/client-verifiedpermissions'
import type { TripRequest } from './policy'

// Amazon Verified Permissions runs the same Cedar rules as a managed AWS service.
// It requires a non-empty namespace, so the local rules are moved into `Cutoff`
// through Cedar's JSON form rather than by editing text. Local Cedar still makes
// every real decision. Verified Permissions only answers the read-only preview.
export const NAMESPACE = 'Cutoff'
const LOCAL_TYPES = new Set(['User', 'Trip', 'Action'])
export const qualify = (type: string) => (LOCAL_TYPES.has(type) ? `${NAMESPACE}::${type}` : type)

function rewrite(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(rewrite)
  if (!node || typeof node !== 'object') return node
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) out[key] = rewrite(value)
  // Entity references look like { type, id }. `is` checks carry `entity_type`.
  if (typeof out.type === 'string' && 'id' in out) out.type = qualify(out.type)
  if (typeof out.entity_type === 'string') out.entity_type = qualify(out.entity_type)
  return out
}

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')
export function avpBundle(policyText = read('./access.cedar'), schemaText = read('./access.cedarschema')) {
  const schema = schemaToJsonWithResolvedTypes(schemaText)
  if (schema.type !== 'success') throw new Error('Cedar schema could not be converted')
  const { ['']: local, ...rest } = schema.json as Record<string, unknown>
  if (!local || Object.keys(rest).length) throw new Error('Expected one unnamed namespace')
  const parts = policySetTextToParts(policyText)
  if (parts.type !== 'success') throw new Error('Cedar policies could not be split')
  const policies = parts.policies.map((text) => {
    const json = policyToJson(text)
    if (json.type !== 'success') throw new Error('Cedar policy could not be converted')
    const back = policyToText(rewrite(json.json) as Parameters<typeof policyToText>[0])
    if (back.type !== 'success') throw new Error('Namespaced policy could not be printed')
    return back.text
  })
  return { schema: { [NAMESPACE]: local }, policies }
}

type Ref = { type: string; id: string }
const ref = (value: unknown): Ref => value as Ref
// The same request, with every entity type moved into the namespace.
export function namespacedRequest(call: TripRequest): TripRequest {
  return rewrite(call) as TripRequest
}

function attribute(value: unknown): AttributeValue {
  if (typeof value === 'boolean') return { boolean: value }
  if (typeof value === 'number' && Number.isSafeInteger(value)) return { long: value }
  if (typeof value === 'string') return { string: value }
  if (value && typeof value === 'object' && '__entity' in value) {
    const e = ref((value as { __entity: unknown }).__entity)
    return { entityIdentifier: { entityType: qualify(e.type), entityId: e.id } }
  }
  throw new Error('Unsupported attribute for Verified Permissions')
}
const record = (values: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, attribute(v)]))
const identifier = (value: unknown) => {
  const e = ref(value)
  return { entityType: qualify(e.type), entityId: e.id }
}

export function avpInput(policyStoreId: string, call: TripRequest): IsAuthorizedCommandInput {
  const action = ref(call.action)
  return {
    policyStoreId,
    principal: identifier(call.principal),
    action: { actionType: qualify(action.type), actionId: action.id },
    resource: identifier(call.resource),
    context: { contextMap: record(call.context as Record<string, unknown>) },
    entities: {
      entityList: (call.entities as EntityJson[]).map((e) => ({
        identifier: identifier(e.uid),
        attributes: record((e.attrs ?? {}) as Record<string, unknown>),
        parents: (e.parents ?? []).map(identifier),
      })),
    },
  }
}

export type AwsCheck = { decision: 'allow' | 'deny' | 'unavailable'; engine: string }
const ENGINE = 'Amazon Verified Permissions'
const storeId = () => {
  const id = process.env.CUTOFF_AVP_STORE?.trim()
  return id && /^[A-Za-z0-9-]{1,200}$/.test(id) ? id : null
}
export const avpConfigured = () => storeId() !== null

let client: import('@aws-sdk/client-verifiedpermissions').VerifiedPermissionsClient | undefined
// Optional and read-only. Returns null when no policy store is configured. A slow or
// failed AWS call never blocks or changes a local decision.
export async function avpDecision(call: TripRequest, timeoutMs = 3000): Promise<AwsCheck | null> {
  const store = storeId()
  if (!store) return null
  try {
    const sdk = await import('@aws-sdk/client-verifiedpermissions')
    client ??= new sdk.VerifiedPermissionsClient({ maxAttempts: 1 })
    const result = await client.send(new sdk.IsAuthorizedCommand(avpInput(store, call)), {
      abortSignal: AbortSignal.timeout(timeoutMs),
    })
    const decision =
      result.errors?.length || !result.decision
        ? 'unavailable'
        : result.decision === 'ALLOW'
          ? 'allow'
          : result.decision === 'DENY'
            ? 'deny'
            : 'unavailable'
    return { decision, engine: ENGINE }
  } catch {
    return { decision: 'unavailable', engine: ENGINE }
  }
}
