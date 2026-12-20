import { frequency, chordInfo, position, tuning, type Session, type Note } from './music.ts'
import { waveform, waveBlob } from './audio.ts'

const changes = [
  'Cmaj7','Am7','Dm7','G7', 'Dm7','G7','Cmaj7','A7',
  'Dm7','G7','Em7','A7', 'Fmaj7','Fm7','Em7','A7',
  'Dm7','G7','Cmaj7','Am7', 'Dm7','G7','Cmaj7','Cmaj7',
]
// Eighth-note grid. A dash sustains the previous note, zero is a rest.
const phrases = [
  [36,-1,43,47,52,-1,50,48], [45,-1,40,43,45,48,47,45],
  [38,41,45,-1,48,47,45,41], [31,-1,38,41,43,-1,35,37],
  [38,-1,41,43,45,48,47,45], [31,38,41,43,47,-1,45,46],
  [48,-1,47,43,40,38,36,-1], [33,37,40,43,-1,42,40,37],
  [38,41,45,48,52,-1,50,48], [47,43,41,38,35,-1,38,39],
  [40,43,47,50,54,52,50,47], [45,-1,49,52,55,54,52,49],
  [53,-1,52,48,45,43,41,-1], [41,44,48,51,50,48,44,41],
  [40,-1,47,50,52,50,47,43], [45,49,52,55,52,-1,49,45],
  [50,48,45,41,38,-1,40,41], [43,45,47,-1,50,47,43,41],
  [40,43,47,48,50,-1,52,55], [57,-1,52,48,45,43,40,37],
  [38,41,45,48,-1,47,45,41], [43,-1,41,38,35,33,31,35],
  [36,40,43,47,48,-1,43,40], [36,-1,-1,-1,-1,-1,0,0],
]
const rate = 22050, beat = 60/96
const duration = phrases.length*4*beat

// A small deterministic synth keeps the example recording and its score in sync.
export function makeDemo() {
  const samples = new Float32Array(duration*rate)
  let seed = 49
  const noise = () => (seed = seed*16807 % 2147483647)/1073741824-1
  const pi = Math.PI
  function render(at: number, len: number, fn: (s: number) => number) {
    const start = Math.round(at*rate), end = Math.min(samples.length,start + Math.floor(len*rate))
    for (let i=start;i<end;i++) {
      const s = (i-start)/rate
      samples[i] += fn(s) * Math.min(1,s*400,(end-i)/(rate*0.025))
    }
  }
  const notes: Note[] = []
  const chords = changes.map((symbol,i) => ({at: i*4*beat,symbol}))
  phrases.forEach((phrase, bar) => {
    const at = bar*4*beat
    const {root,tones} = chordInfo(changes[bar])
    // Short, syncopated electric piano voicings.
    for (const off of [0,2.52]) {
      const length = (off ? 1.15 : 2.3)*beat
      for (const step of tones) {
        const midi = 53 + (root+step+7)%12 + (step === 0 ? 0 : 12)
        const f = frequency(midi)*2*pi
        render(at+off*beat,length,s => 0.042*Math.exp(-1.6*s)*
          Math.sin(f*s + 0.42*Math.sin(2.003*f*s)*Math.exp(-5*s)) * (1+0.12*Math.sin(28*s)))
      }
    }
    phrase.forEach((midi,k) => {
      const time = at + (k*0.5 + (k%2)*0.037)*beat
      const velocity = 0.85 + noise()*0.13
      if (midi > 0) {
        let n = 1
        while (phrase[k+n] === -1) n++
        const len = (n*0.5 - (k%2)*0.037)*beat*(k===0 ? 0.94 : 0.79+noise()*0.09)
        const string = position(midi, 4)
        notes.push({at:time,duration:len,midi,string})
        const f = frequency(midi)*2*pi
        render(time,len,s => {
          const phase = f*(s+0.00045*(1-Math.exp(-45*s)))
          const harmonics = Math.sin(2*phase)*0.43 + Math.sin(3.001*phase)*0.22 +
            (Math.sin(4.003*phase)*0.14+Math.sin(6.009*phase)*0.09)*Math.exp(-15*s)
          return 0.46*velocity*Math.exp(-2*s)*(Math.sin(phase)+Math.exp(-4*s)*harmonics+
            noise()*0.12*Math.exp(-110*s))
        })
      }
      if (bar===23 && k>1) return
      // Kick, hats and a short snare backbeat.
      if (k===0 || k===5 || (k===3 && bar%2)) render(time,0.22,s =>
        0.34*Math.exp(-18*s)*Math.sin(2*pi*(50*s+2.6*(1-Math.exp(-50*s)))))
      if (k===2 || k===6) render(time+0.009,0.19,s =>
        0.16*Math.exp(-21*s)*(Math.sin(2*pi*184*s)+noise()*1.5))
      let prior=0
      render(time,0.115,s => {
        const v=noise(), hi=v-prior
        prior=v
        return 0.08*hi*Math.exp(-(k%2?34:66)*s)
      })
    })
  })
  // Keep the phrase centred around fifth position.
  notes.forEach(n => { if (n.midi===tuning[0]) n.string=1 })
  const session: Session = {id:'demo',source:'demo',title:'Midnight Changes',key:'C major',
    duration,bpm:96,beats:4,offset:0,notes,chords,peaks:waveform(samples),updated:0}
  return {session, audio:waveBlob(samples,rate)}
}
