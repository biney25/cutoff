import { HOSTED } from './hosted'
import { useQuery } from '@tanstack/react-query'
import type { Capabilities } from '../../packages/contracts/assist'
import { capabilities } from './api'
import { useApp } from './context'

// Names shown beside every assistance button, so the traveler always sees which company's
// service receives the text. Unknown stays generic rather than guessing a provider.
export function assistLabels(c?: Pick<Capabilities, 'textProvider'> | null) {
  const p = c?.textProvider
  return {
    name: p === 'bedrock' ? 'AI' : p === 'meta' ? 'Muse' : 'AI assistance',
    provider: p === 'bedrock' ? 'Amazon Bedrock' : p === 'meta' ? 'Meta' : 'the model provider',
  }
}
export const modelLabel = (model: string) =>
  model.startsWith('muse-')
    ? model.replace('muse-', 'Muse ')
    : /nova-2-lite/.test(model)
      ? 'Amazon Nova 2 Lite'
      : model

// The Delhi example promises no API requests, so it never asks. It still shows provider
// names if an earlier screen already fetched them.
export function useAssist(fetch = true) {
  const { museOff } = useApp()
  const enabled = !HOSTED && fetch && !museOff
  const query = useQuery({
    queryKey: ['assist'],
    queryFn: ({ signal }) => capabilities(signal),
    retry: false,
    enabled,
  })
  // A cached capability cannot turn an unavailable or opted-out service back on.
  const canText = enabled && query.isSuccess && !!query.data?.text && !!query.data.textProvider
  return {
    ...query,
    labels: assistLabels(query.data),
    canText,
    canCompare: canText && !!query.data?.contrast,
  }
}
