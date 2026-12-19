import { AssistError, loadCredential, metaText, speech } from './provider'
import { bedrockText } from './bedrock'
import { draft } from './muse'
import type { DraftInput } from '../../packages/contracts/assist'

// Text runs on Amazon Bedrock when CUTOFF_TEXT_PROVIDER=bedrock, otherwise on Meta.
// Voice always needs the Meta key, because the AWS free plan has no transcription service.
const key = loadCredential()
const text = process.env.CUTOFF_TEXT_PROVIDER === 'bedrock' ? bedrockText() : key ? metaText(key) : null
process.send?.({ ready: !!text || !!key, text: text?.name ?? null, voice: key ? 'meta' : null })
process.on('disconnect', () => process.exit(0))
process.on('message', async (message: { id: string; audio?: Buffer; input?: DraftInput }) => {
  try {
    let result
    if (message.audio) {
      if (!key) throw new AssistError('unavailable')
      result = await speech(key, message.audio)
    } else {
      if (!text) throw new AssistError('unavailable')
      result = await draft(text, message.input!)
    }
    process.send?.({ id: message.id, result })
  } catch (error) {
    process.send?.({ id: message.id, error: error instanceof AssistError ? error.code : 'invalid' })
  } finally {
    message.audio?.fill(0)
  }
})
