import { analyze } from './analysis.ts'
import { waveform } from './audio.ts'
self.onmessage = ({ data: {samples, rate, settings} }) => {
  try {
    const result = analyze(samples, rate, settings, progress => self.postMessage({ progress }))
    self.postMessage({result:{...result,peaks:waveform(samples)}})
  } catch (error) {
    self.postMessage({error: (error as Error).message})
  }
}
