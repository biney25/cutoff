import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { parseEnv } from 'node:util'
import { z } from 'zod'
import { safeText, clean } from '../../packages/domain/evidence'

export const models = {
  quick: 'muse-ember-1.1',
  mixed: 'muse-spark-1.3',
  contrast: 'muse-wonder-1.0',
  speech: 'muse-voice-transcribe-1.0',
} as const
export type Route = Exclude<keyof typeof models, 'speech'>
export const effort = { quick: 'minimal', mixed: 'minimal', contrast: 'medium' } as const
export class AssistError extends Error {
  constructor(
    public code:
      'unavailable' | 'timeout' | 'rejected' | 'busy' | 'invalid' | 'quiet' | 'private' | 'unsupported',
    public status?: number,
  ) {
    super(code)
  }
}
// Only a backend process calls this. Never mirror the key into process.env or exception text.
export function loadCredential() {
  const file = process.env.CUTOFF_META_FILE
  if (!file || !isAbsolute(file)) return null
  try {
    return parseEnv(readFileSync(file, 'utf8')).META_MODEL_API_KEY?.trim() || null
  } catch {
    return null
  }
}
async function invoke(key: string, path: string, body: FormData | string) {
  const signal = AbortSignal.timeout(7000)
  try {
    const response = await fetch('https://api.meta.ai/v1/' + path, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: {
        Authorization: 'Bearer ' + key,
        ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new AssistError(
        response.status === 429 ? 'busy' : response.status >= 500 ? 'unavailable' : 'rejected',
        response.status,
      )
    }
    return (await response.json()) as unknown
  } catch (err) {
    if (err instanceof AssistError) throw err
    throw new AssistError(signal.aborted ? 'timeout' : 'unavailable')
  }
}
const completion = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().max(12000) }) })).min(1),
})
export async function complete(key: string, route: Route, system: string, input: string, schema: object) {
  const response = await invoke(
    key,
    'chat/completions',
    JSON.stringify({
      model: models[route],
      reasoning_effort: effort[route],
      max_tokens: 1400,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: input },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'cutoff_draft', schema } },
    }),
  )
  try {
    return JSON.parse(completion.parse(response).choices[0].message.content) as unknown
  } catch {
    throw new AssistError('invalid')
  }
}

// A text provider answers one structured request. Meta and Amazon Bedrock both fit this
// shape, so the adapter in muse.ts applies the same checks whichever one answers.
export type TextProvider = {
  name: 'meta' | 'bedrock'
  model: (route: Route) => string
  complete: (route: Route, system: string, input: string, schema: object) => Promise<unknown>
}
export const metaText = (key: string): TextProvider => ({
  name: 'meta',
  model: (route) => models[route],
  complete: (route, system, input, schema) => complete(key, route, system, input, schema),
})

// Browser capture emits canonical 44-byte PCM WAV headers without additional chunks.
export function validateAudio(audio: Buffer) {
  const data = audio.byteLength - 44
  const label = (i: number, s: string) => audio.toString('ascii', i, i + s.length) === s
  if (
    data < 3200 ||
    data > 640000 ||
    data % 2 ||
    !label(0, 'RIFF') ||
    audio.readUInt32LE(4) !== data + 36 ||
    !label(8, 'WAVEfmt ') ||
    audio.readUInt32LE(16) !== 16 ||
    audio.readUInt16LE(20) !== 1 ||
    audio.readUInt16LE(22) !== 1 ||
    audio.readUInt32LE(24) !== 16000 ||
    audio.readUInt32LE(28) !== 32000 ||
    audio.readUInt16LE(32) !== 2 ||
    audio.readUInt16LE(34) !== 16 ||
    !label(36, 'data') ||
    audio.readUInt32LE(40) !== data
  )
    throw new AssistError('unsupported')
  let power = 0
  for (let i = 44; i < audio.length; i += 2) power += audio.readInt16LE(i) ** 2
  if (Math.sqrt((2 * power) / data) < 50) throw new AssistError('quiet')
}
export async function speech(key: string, audio: Buffer) {
  validateAudio(audio)
  const start = performance.now()
  const form = new FormData()
  const config = {
    mode: 'PUSH_TO_TALK',
    model: models.speech,
    audioEncoding: 'WAV',
    languageBias: ['English', 'Hindi'],
  }
  form.append('request', new Blob([JSON.stringify(config)], { type: 'application/json' }), 'request.json')
  form.append('audio', new Blob([new Uint8Array(audio)], { type: 'audio/wav' }), 'voice.wav')
  const response = await invoke(key, 'asr/transcribe?sessionId=' + crypto.randomUUID(), form)
  const output = z.object({ transcript: z.string().max(500) }).safeParse(response)
  if (!output.success) throw new AssistError('invalid')
  const text = clean(output.data.transcript)
  if (!text) throw new AssistError('quiet')
  if (!safeText(text)) throw new AssistError('private')
  return { text, model: models.speech, elapsed: Math.round(performance.now() - start) }
}
