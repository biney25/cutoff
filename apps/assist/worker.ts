import { AssistError, loadCredential, speech } from './provider'
import { draft } from './muse'
import type { DraftInput } from '../../packages/contracts/assist'

const key = loadCredential()
process.send?.({ ready: !!key })
process.on('disconnect', () => process.exit(0))
process.on('message', async (message: { id: string; audio?: Buffer; input?: DraftInput }) => {
  try {
    if (!key) throw new AssistError('unavailable')
    const result = message.audio ? await speech(key, message.audio) : await draft(key, message.input!)
    process.send?.({ id: message.id, result })
  } catch (error) {
    process.send?.({ id: message.id, error: error instanceof AssistError ? error.code : 'invalid' })
  } finally {
    message.audio?.fill(0)
  }
})
