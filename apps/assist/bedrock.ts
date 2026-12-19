import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime'
import { AssistError, type TextProvider } from './provider'

// Model and routing choices belong to the deployment. Never choose a cross-region
// profile implicitly. Mumbai has no in-region Nova 2 Lite endpoint.
export function bedrockModel(env: NodeJS.ProcessEnv = process.env) {
  const model = env.CUTOFF_BEDROCK_MODEL?.trim()
  const region = env.AWS_REGION?.trim() || env.AWS_DEFAULT_REGION?.trim()
  if (!model || (region === 'ap-south-1' && model === 'amazon.nova-2-lite-v1:0')) return undefined
  return model
}
const TOOL = 'cutoff_answer'

export type Send = (input: ConverseCommandInput, signal: AbortSignal) => Promise<ConverseCommandOutput>
let client: import('@aws-sdk/client-bedrock-runtime').BedrockRuntimeClient | undefined
const awsSend: Send = async (input, signal) => {
  const sdk = await import('@aws-sdk/client-bedrock-runtime')
  client ??= new sdk.BedrockRuntimeClient({ maxAttempts: 1 })
  return client.send(new sdk.ConverseCommand(input), { abortSignal: signal })
}

// Bedrock errors carry a name. Map them to the same codes the Meta path uses.
function failure(error: unknown, signal: AbortSignal) {
  const name = (error as { name?: string })?.name ?? ''
  if (signal.aborted || name === 'AbortError' || name === 'TimeoutError') return new AssistError('timeout')
  if (/Throttling|ServiceQuotaExceeded|TooManyRequests/.test(name)) return new AssistError('busy')
  if (/AccessDenied|Validation|ResourceNotFound|UnrecognizedClient|ModelNotReady/.test(name))
    return new AssistError('rejected')
  return new AssistError('unavailable')
}

export function bedrockText(modelId: string, send: Send = awsSend, timeoutMs = 7000): TextProvider {
  return {
    name: 'bedrock',
    // A custom profile ARN can contain an account number.
    model: () => (modelId.startsWith('arn:') ? 'Amazon Bedrock' : modelId),
    async complete(_route, system, input, schema) {
      const signal = AbortSignal.timeout(timeoutMs)
      let output: ConverseCommandOutput
      try {
        output = await send(
          {
            modelId,
            system: [{ text: system }],
            messages: [{ role: 'user', content: [{ text: input }] }],
            inferenceConfig: { maxTokens: 1400, temperature: 0 },
            // One forced tool makes the model answer in exactly the requested JSON shape.
            toolConfig: {
              tools: [
                {
                  toolSpec: {
                    name: TOOL,
                    description: 'Return the answer in exactly this structure.',
                    inputSchema: { json: schema as never },
                  },
                },
              ],
              toolChoice: { any: {} },
            },
          },
          signal,
        )
      } catch (error) {
        throw failure(error, signal)
      }
      const use = output.output?.message?.content?.find((block) => block.toolUse)?.toolUse
      if (!use || use.name !== TOOL || !use.input || typeof use.input !== 'object')
        throw new AssistError('invalid')
      return use.input as unknown
    },
  }
}
