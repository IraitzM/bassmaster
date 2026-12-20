import { frequency, clamp } from './music.ts'

export function waveBlob(samples: Float32Array, sampleRate: number) {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const data = new DataView(buffer)
  function label(at: number, tag: string) {
    for (let i=0; i<tag.length; i++) data.setUint8(at+i, tag.charCodeAt(i))
  }
  label(0,'RIFF')
  data.setUint32(4, buffer.byteLength - 8, true)
  label(8,'WAVEfmt ')
  data.setUint32(16, 16, true)
  data.setUint16(20, 1, true)
  data.setUint16(22, 1, true)
  data.setUint32(24, sampleRate, true)
  data.setUint32(28, sampleRate * 2, true)
  data.setUint16(32, 2, true)
  data.setUint16(34, 16, true)
  label(36,'data')
  data.setUint32(40, samples.length*2, true)
  for (let i=0;i<samples.length;i++) data.setInt16(44 + 2*i, clamp(samples[i],-1,1)*32767, true)
  return new Blob([buffer], {type:'audio/wav'})
}

export function waveform(samples: Float32Array) {
  const count = 1800
  let max = 0
  const values = Array.from({length:count}, (_,i) => {
    const end = Math.floor((i+1) * samples.length / count)
    let sum = 0, peak = 0
    const start = Math.floor(i * samples.length / count)
    for (let j=start;j<end;j++) {
      const x = Math.abs(samples[j])
      peak = Math.max(peak,x)
      sum += x*x
    }
    const value = Math.sqrt(sum / Math.max(1,end-start)) + peak * 0.18
    max = Math.max(max, value)
    return value
  })
  return values.map(v => Math.round(1000*v/(max || 1))/1000)
}

let previewContext: AudioContext | undefined
export function audition(midi: number) {
  const ctx = previewContext ??= new AudioContext()
  void ctx.resume()
  const t = ctx.currentTime
  for (const [multiple, level] of [[1,0.3],[2,0.13],[3,0.07],[4,0.02]]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.frequency.value = frequency(midi)*multiple
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(level,t+0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001,t+0.95/Math.sqrt(multiple))
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t+1)
  }
}
