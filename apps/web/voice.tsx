import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Trash2, ArrowRight } from 'lucide-react'
import { voice, message } from './api'
import { Button, Field, Modal, Notice } from './ui'
import { safeText, privacyHint } from '../../packages/domain/evidence'
import { useApp } from './context'

export function wav(samples: Int16Array) {
  const data = new ArrayBuffer(44 + samples.byteLength)
  const view = new DataView(data)
  const tag = (start: number, word: string) =>
    [...word].forEach((s, i) => view.setUint8(start + i, s.charCodeAt(0)))
  tag(0, 'RIFF')
  view.setUint32(4, 36 + samples.byteLength, true)
  tag(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true)
  view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  view.setUint32(40, samples.byteLength, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, s, true))
  return new Blob([data], { type: 'audio/wav' })
}
type MicCapture = {
  stream?: MediaStream
  context?: AudioContext
  node?: AudioWorkletNode
  timer?: number
  limit?: number
  cancelled?: boolean
}
function stop(c: MicCapture) {
  c.cancelled = true
  c.stream?.getTracks().forEach((t) => t.stop())
  c.node?.port.postMessage('discard')
  c.node?.disconnect()
  c.node?.port.close()
  c.context?.close().catch(() => {})
  clearInterval(c.timer)
  clearTimeout(c.limit)
}

export function Speak({
  close,
  use,
  unavailable = false,
}: {
  close: () => void
  use: (s: string) => void
  unavailable?: boolean
}) {
  const { museOff } = useApp()
  const [phase, setPhase] = useState<'ready' | 'opening' | 'live' | 'recorded' | 'pending' | 'review'>(
    'ready',
  )
  const [error, fail] = useState('')
  const [text, setText] = useState('')
  const [seconds, tick] = useState(0)
  const recorder = useRef<MicCapture>({})
  const pending = useRef<AbortController | null>(null)
  const clip = useRef<Blob | null>(null)
  const unsupported =
    !window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode
  useEffect(() => {
    function end() {
      stop(recorder.current)
      clip.current = null
      pending.current?.abort()
    }
    const hidden = () => {
      if (document.hidden && (recorder.current.stream?.active || !recorder.current.cancelled)) {
        end()
        setPhase('ready')
        fail('Recording discarded when you left the tab.')
      }
    }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', end)
    return () => {
      end()
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', end)
    }
  }, [])
  async function start() {
    const r: MicCapture = {}
    recorder.current = r
    setPhase('opening')
    fail('')
    tick(0)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      })
      r.stream = stream
      if (r.cancelled) {
        stop(r)
        return
      }
      const ctx = new AudioContext({ sampleRate: 16000 })
      r.context = ctx
      await ctx.audioWorklet.addModule('/capture.js')
      if (r.cancelled) return
      await ctx.resume()
      if (r.cancelled) return
      if (ctx.sampleRate !== 16000) throw Error('sample rate')
      const node = new AudioWorkletNode(ctx, 'short-clip', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        channelCountMode: 'explicit',
      })
      r.node = node
      node.port.onmessage = ({ data }: { data: Int16Array }) => {
        if (r.cancelled) return
        stop(r)
        if (!data.some((v) => Math.abs(v) > 110)) {
          fail('No clear audio. Check your microphone or type instead.')
          setPhase('ready')
          return
        }
        clip.current = wav(data)
        tick(Math.ceil(data.length / 16000))
        data.fill(0)
        setPhase('recorded')
      }
      ctx.createMediaStreamSource(stream).connect(node)
      node.connect(ctx.destination)
      const started = performance.now()
      r.timer = window.setInterval(
        () => tick(Math.min(20, Math.floor((performance.now() - started) / 1000))),
        250,
      )
      r.limit = window.setTimeout(() => {
        node.port.postMessage('stop')
        stream.getTracks().forEach((t) => t.stop())
      }, 20000)
      setPhase('live')
    } catch (e) {
      if (r.cancelled) return
      stop(r)
      setPhase('ready')
      fail(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Microphone permission denied. Keep typing or enable it in your browser later.'
          : 'Microphone unavailable. Your typed details are still here.',
      )
    }
  }
  async function send() {
    if (!clip.current) return
    const ac = new AbortController()
    pending.current = ac
    setPhase('pending')
    try {
      const result = await voice(clip.current, ac.signal)
      if (!ac.signal.aborted) {
        setText(result.text)
        setPhase('review')
      }
    } catch (e) {
      if (!ac.signal.aborted) {
        fail(message(e))
        setPhase('ready')
      }
    } finally {
      clip.current = null
    }
  }
  return (
    <Modal title="Speak instead" close={close}>
      <div className="stack">
        {error && <Notice tone="error">{error}</Notice>}
        {unsupported || museOff || unavailable ? (
          <Notice>
            {museOff
              ? 'Muse is turned off.'
              : unsupported
                ? 'This browser can’t record in this tab.'
                : 'Voice transcription is unavailable.'}{' '}
            You can type instead.
          </Notice>
        ) : (
          <>
            {phase === 'ready' && (
              <>
                <p>
                  Describe a fictional arrival in up to 20 seconds. Only send it to Meta’s Muse Voice
                  Transcribe after recording. Leave out personal details.
                </p>
                <Button onClick={start}>
                  <Mic size={18} />
                  Start recording
                </Button>
              </>
            )}
            {phase === 'opening' && <p role="status">Waiting for microphone permission…</p>}
            {phase === 'live' && (
              <>
                <h3 className="record">
                  <span className="orange-dot" /> Recording · 0:{String(seconds).padStart(2, '0')} / 0:20
                </h3>
                <progress value={seconds} max={20} aria-label="Seconds captured" />
                <Button onClick={() => recorder.current.node?.port.postMessage('stop')}>
                  <Square size={16} />
                  Stop recording
                </Button>
              </>
            )}
            {phase === 'recorded' && (
              <>
                <p>
                  Recorded {seconds} seconds. Nothing has been uploaded. You’ll be able to edit the words
                  before using them.
                </p>
                <Button onClick={send}>
                  Send audio to Meta <ArrowRight size={16} />
                </Button>
              </>
            )}
            {phase === 'pending' && <p role="status">Transcribing with Muse…</p>}
            {phase === 'review' && (
              <>
                <Notice>
                  Check times and words like “not”. Your speech is an estimate, never a provider quote.
                </Notice>
                <Field label="Edit transcript">
                  <textarea value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
                </Field>
                <p className="transcript">
                  {text
                    .split(
                      /(\b(?:\d+(?::\d+)?|a\.?m|p\.?m|not|no|never|don’t|don’t|don't|before|after|seven|six|nahi|mat|saat|shaam|baje)\b|शाम|बजे|मत|नहीं|सात|छह|सुबह)/gi,
                    )
                    .map((v, i) => (i % 2 ? <mark key={i}>{v}</mark> : v))}
                </p>
                {!safeText(text) && <Notice tone="error">{privacyHint}</Notice>}
                <Button disabled={!text.trim() || !safeText(text)} onClick={() => use(text.trim())}>
                  Use edited words
                </Button>
              </>
            )}
          </>
        )}
        <Button variant="text" onClick={close}>
          {phase === 'ready' ? (
            'Return to typing'
          ) : phase === 'pending' ? (
            'Cancel and return'
          ) : (
            <>
              <Trash2 size={16} />
              Discard
            </>
          )}
        </Button>
      </div>
    </Modal>
  )
}
