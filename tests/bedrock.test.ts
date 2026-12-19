import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { ConverseCommandInput } from '@aws-sdk/client-bedrock-runtime'
import { bedrockModel, bedrockText, type Send } from '../apps/assist/bedrock'
import { draft } from '../apps/assist/muse'
import { AssistError } from '../apps/assist/provider'
import { assistLabels, modelLabel } from '../apps/web/assist-info'

// A stand-in for Bedrock that records the request and answers through the forced tool.
function fake(answer: unknown, error?: Error) {
  const sent: ConverseCommandInput[] = []
  const send: Send = async (input) => {
    sent.push(input)
    if (error) throw error
    return {
      output: {
        message: {
          role: 'assistant',
          content: [{ toolUse: { toolUseId: 't1', name: 'cutoff_answer', input: answer as never } }],
        },
      },
      stopReason: 'tool_use',
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      metrics: { latencyMs: 1 },
      $metadata: {},
    }
  }
  return { send, sent }
}
const named = (name: string) => Object.assign(new Error(name), { name })

const testModel = 'example-model-v1:0'
test('Bedrock stays off without an explicit model or with an unsupported Mumbai model', () => {
  assert.equal(bedrockModel({}), undefined)
  assert.equal(bedrockModel({ AWS_REGION: 'ap-south-1', CUTOFF_BEDROCK_MODEL: ' ' }), undefined)
  assert.equal(
    bedrockModel({ AWS_REGION: 'ap-south-1', CUTOFF_BEDROCK_MODEL: 'amazon.nova-2-lite-v1:0' }),
    undefined,
  )
  assert.equal(bedrockModel({ AWS_REGION: 'ap-south-1', CUTOFF_BEDROCK_MODEL: testModel }), testModel)
})

test('Bedrock uses the selected model, a single required tool and zero temperature', async () => {
  const { send, sent } = fake({ variant: 'short' })
  const provider = bedrockText(testModel, send)
  assert.equal(provider.name, 'bedrock')
  assert.equal(provider.model('quick'), testModel)
  assert.equal(bedrockText('arn:example:private-profile', send).model('quick'), 'Amazon Bedrock')
  assert.deepEqual(await provider.complete('quick', 'system words', 'user words', { type: 'object' }), {
    variant: 'short',
  })
  const [input] = sent
  assert.equal(input.modelId, testModel)
  assert.deepEqual(input.system, [{ text: 'system words' }])
  assert.deepEqual(input.messages, [{ role: 'user', content: [{ text: 'user words' }] }])
  assert.equal(input.inferenceConfig?.temperature, 0)
  assert.deepEqual(input.toolConfig?.toolChoice, { any: {} })
  assert.equal(input.toolConfig?.tools?.length, 1)
})

test('Bedrock failures map to the same codes as the Meta path', async () => {
  const cases: [Error | undefined, unknown, AssistError['code']][] = [
    [named('ThrottlingException'), {}, 'busy'],
    [named('AccessDeniedException'), {}, 'rejected'],
    [named('ValidationException'), {}, 'rejected'],
    [named('InternalServerException'), {}, 'unavailable'],
    [named('TimeoutError'), {}, 'timeout'],
    [undefined, 'not an object', 'invalid'],
  ]
  for (const [error, answer, code] of cases) {
    const provider = bedrockText(testModel, fake(answer, error).send)
    await assert.rejects(
      provider.complete('quick', 's', 'i', {}),
      (e: unknown) => e instanceof AssistError && e.code === code,
      String(error?.name ?? answer),
    )
  }
  // A reply without the forced tool is never trusted.
  const silent: Send = async () => ({
    output: { message: { role: 'assistant', content: [{ text: '{"variant":"short"}' }] } },
    stopReason: 'end_turn',
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    metrics: { latencyMs: 1 },
    $metadata: {},
  })
  await assert.rejects(bedrockText(testModel, silent).complete('quick', 's', 'i', {}), /invalid/)
})

test('a Bedrock suggestion passes through the same source checks as Meta', async () => {
  const note = 'I land in Delhi at 19:00 on 19 Dec 2026.'
  const excerpt = 'Fixed pickup by 18:00. Request a pickup change before 17:00.'
  const { send } = fake({ time: '19:00', city: 'Delhi', bookings: ['F:1:2'] })
  const r = await draft(bedrockText(testModel, send), {
    turn: randomUUID(),
    task: 'setup',
    note,
    excerpts: [excerpt],
  })
  assert.equal(r.model, testModel)
  assert.equal(r.arrival.time, '19:00')
  assert.equal(r.arrival.zone, 'Asia/Kolkata')
  const hint = r.candidates[0].hint
  assert.equal(hint.requiredTime, '18:00')
  assert.equal(hint.actionTime, '17:00')
  assert.equal(hint.pickup, 'fixed')

  // A model that invents a landing time not in the traveler's words is overruled.
  const invented = fake({ time: '21:40', city: 'Delhi', bookings: ['F:1:2'] })
  const checked = await draft(bedrockText(testModel, invented.send), {
    turn: randomUUID(),
    task: 'setup',
    note,
    excerpts: [excerpt],
  })
  assert.equal(checked.arrival.time, '')
  assert.equal(checked.clarify, 'time')
})

test('every assistance label names the provider that receives the text', () => {
  assert.deepEqual(assistLabels({ textProvider: 'bedrock' }), { name: 'AI', provider: 'Amazon Bedrock' })
  assert.deepEqual(assistLabels({ textProvider: 'meta' }), { name: 'Muse', provider: 'Meta' })
  assert.deepEqual(assistLabels(undefined), { name: 'AI assistance', provider: 'the model provider' })
  assert.equal(modelLabel('amazon.nova-2-lite-v1:0'), 'Amazon Nova 2 Lite')
  assert.equal(modelLabel('muse-spark-1.3'), 'Muse spark-1.3')
})

test('an arrival must agree with the latest unambiguous time in the update', async () => {
  for (const [note, time, expected] of [
    ['Landing in Delhi at 7:30 pm on 22 Dec 2026.', '21:40', ''],
    ['My flight lands in Delhi this evening.', '21:40', ''],
    ['Now landing in Delhi at 19:30 instead of 17:15.', '17:15', ''],
    ['I land at 7:30 pm rather than 5:15.', '05:15', ''],
    ['I arrive at 19:30 or 20:30.', '19:30', ''],
    ['I land in Delhi at 7:30 pm instead of 5:15.', '19:30', '19:30'],
    ['Delhi mein shaam saat baje land karunga.', '19:00', '19:00'],
    ['My train reaches Delhi at 19:00.', '19:00', '19:00'],
  ]) {
    const provider = bedrockText(testModel, fake({ time, city: 'Delhi', bookings: [] }).send)
    const result = await draft(provider, { turn: randomUUID(), task: 'estimate', note, excerpts: [] })
    assert.equal(result.arrival.time, expected, note)
    if (!expected) assert.equal(result.clarify, 'time', note)
  }
})
