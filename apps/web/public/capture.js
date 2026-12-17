/* global AudioWorkletProcessor, registerProcessor */
class ShortClip extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = new Int16Array(320000)
    this.cursor = 0
    this.done = false
    this.port.onmessage = ({ data }) => {
      if (data === 'stop') this.finish()
      if (data === 'discard') {
        this.buffer.fill(0)
        this.done = true
      }
    }
  }
  finish() {
    if (this.done) return
    this.done = true
    const clip = this.buffer.slice(0, this.cursor)
    this.buffer.fill(0)
    this.port.postMessage(clip, [clip.buffer])
  }
  process(inputs) {
    if (this.done) return false
    const mono = inputs[0]?.[0]
    if (mono)
      for (const value of mono) {
        this.buffer[this.cursor++] = Math.round(Math.min(1, Math.max(-1, value)) * 32767)
        if (this.cursor === 320000) {
          this.finish()
          return false
        }
      }
    return true
  }
}
registerProcessor('short-clip', ShortClip)
