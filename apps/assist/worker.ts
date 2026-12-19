import { AssistError, loadCredential, metaText, speech } from './provider'
import { bedrockModel, bedrockText } from './bedrock'
import { draft } from './muse'
import type { DraftInput } from '../../packages/contracts/assist'

// If the selected text provider is unavailable, never silently send the text to another.
const key = loadCredential()
const onBedrock = process.env.CUTOFF_TEXT_PROVIDER === 'bedrock'
const model = onBedrock ? bedrockModel() : undefined
const text = onBedrock ? (model ? bedrockText(model) : null) : key ? metaText(key) : null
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
