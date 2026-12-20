// Times are seconds in the source recording, independent of practice speed.
export type Note = { at: number; duration: number; midi: number; string: number }
export type Chord = { at: number; symbol: string; scale?: string }
export type Session = {
  id: string; title: string; source: 'demo' | 'file' | 'tab' | 'youtube'
  videoId?: string; start?: number; duration: number; bpm: number; beats: number
  key: string; offset: number; peaks: number[]
  notes: Note[]; chords: Chord[]; updated: number
}
export type Loop = { a: number; b: number; on: boolean }

export const tuning = [43, 38, 33, 28] // top row of bass tab is the G string
export const strings = ['G', 'D', 'A', 'E']
export const roots = ['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B']
const sharps = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
export const pc = (midi: number) => ((midi % 12) + 12) % 12
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
export const name = (midi: number, sharp = false) => (sharp ? sharps : roots)[pc(midi)]
export const withOctave = (midi: number) => name(midi) + (Math.floor(midi / 12) - 1)
export const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export function position(midi: number, near = 5) {
  let best = 0, cost = Infinity
  tuning.forEach((open, string) => {
    const fret = midi - open
    const distance = Math.abs(fret - near)
    if (fret >= 0 && fret <= 24 && distance < cost) {
      cost = distance
      best = string
    }
  })
  return best
}
export const clock = (s: number, digits = 0) => {
  const ticks = Math.floor(Math.max(0, s) * 10 ** digits + 1e-6) / 10 ** digits
  return String(Math.floor(ticks / 60)).padStart(2, '0') + ':' +
    (ticks % 60).toFixed(digits).padStart(2 + (digits ? digits + 1 : 0), '0')
}
export function parseTime(value: string) {
  if (!/^\d+(:[0-5]?\d)?(\.\d+)?$/.test(value.trim())) return NaN
  const parts = value.split(':').map(Number)
  return parts.length === 1 ? parts[0] : parts[0] * 60 + parts[1]
}

export const scales: Record<string, number[]> = {
  Ionian: [0,2,4,5,7,9,11], Dorian: [0,2,3,5,7,9,10], Phrygian: [0,1,3,5,7,8,10],
  Lydian: [0,2,4,6,7,9,11], Mixolydian: [0,2,4,5,7,9,10], Aeolian: [0,2,3,5,7,8,10],
  Locrian: [0,1,3,5,6,8,10], 'Melodic minor': [0,2,3,5,7,9,11],
  'Harmonic minor': [0,2,3,5,7,8,11], 'Lydian dominant': [0,2,4,6,7,9,10],
  Altered: [0,1,3,4,6,8,10], 'Major pentatonic': [0,2,4,7,9], 'Minor pentatonic': [0,3,5,7,10],
  Blues: [0,3,5,6,7,10], 'Whole tone': [0,2,4,6,8,10], 'Diminished': [0,2,3,5,6,8,9,11],
}
export const qualities: Record<string, number[]> = {
  '': [0,4,7], m: [0,3,7], maj7: [0,4,7,11], m7: [0,3,7,10], '7': [0,4,7,10],
  m7b5: [0,3,6,10], dim: [0,3,6], dim7: [0,3,6,9], aug: [0,4,8], sus2: [0,2,7],
  sus4: [0,5,7], '7sus4': [0,5,7,10], '6': [0,4,7,9], m6: [0,3,7,9],
  '9': [0,4,7,10,2], m9: [0,3,7,10,2], maj9: [0,4,7,11,2], '7b9': [0,4,7,10,1],
  '7#9': [0,4,7,10,3], '7alt': [0,4,10], '13': [0,4,7,10,9],
}
export const degrees = ['1','♭2','2','♭3','3','4','♭5','5','♭6','6','♭7','7']
const intervals = ['root','flat second','second','minor third','major third','fourth','flat fifth','fifth','minor sixth','major sixth','minor seventh','major seventh']
export const unknown: Chord = {at: 0, symbol: 'N.C.'}
export function chordInfo(symbol: string) {
  const prefix = roots.find(r => symbol.startsWith(r) && symbol.slice(r.length) in qualities)
  const root = prefix ? roots.indexOf(prefix) : -1
  const quality = prefix ? symbol.slice(prefix.length) : ''
  return { root, quality, tones: prefix ? qualities[quality] : [] }
}
export function scaleOptions(chord: Chord, notes: Note[], key: string) {
  const {root, tones, quality} = chordInfo(chord.symbol)
  if (root < 0) return []
  const tonic = roots.indexOf(key.split(' ')[0])
  const keyScale = key.endsWith('minor') ? scales.Aeolian : scales.Ionian
  const preferred = quality.startsWith('m7b5') ? 'Locrian' : quality.startsWith('dim') ? 'Diminished' :
    quality.startsWith('m') && !quality.startsWith('maj') ? 'Dorian' :
    quality === 'aug' ? 'Whole tone' : /alt|7[b#]/.test(quality) ? 'Altered' :
    tones.includes(10) ? 'Mixolydian' : 'Ionian'
  return Object.entries(scales).map(([label, steps]) => {
    let score = label === preferred ? 0.6 : 0
    score -= 3 * tones.filter(i => !steps.includes(i)).length
    score -= Math.max(0, steps.length - 7) * 0.8
    if (tonic >= 0) score -= steps.filter(i => !keyScale.includes(pc(root + i - tonic))).length * 0.42
    const outside = notes.filter(n => !steps.includes(pc(n.midi - root)))
    score -= outside.reduce((s,n) => s + clamp(n.duration * 3, 0.25, 1.5), 0)
    return { label, score, matched: notes.length - outside.length }
  }).sort((a,b) => b.score - a.score)
}
export function harmony(chord: Chord, notes: Note[], key: string) {
  const {root, tones} = chordInfo(chord.symbol)
  const options = scaleOptions(chord, notes, key)
  const scale = chord.scale || options[0]?.label || ''
  const steps = scales[scale] || []
  const degree = (midi: number) => pc(midi - root)
  const role = (midi: number) => root < 0 ? 'neutral' : tones.includes(degree(midi)) ? 'tone' :
    steps.includes(degree(midi)) ? 'scale' : 'outside'
  function spell(midi: number) {
    if (root < 0) return name(midi)
    const index = steps.indexOf(degree(midi))
    if (steps.length === 7 && index >= 0 && scale !== 'Altered') {
      const letters = 'CDEFGAB'
      const letter = letters[(letters.indexOf(name(root)[0]) + index) % 7]
      const delta = pc(midi - roots.indexOf(letter))
      if (delta === 0 || delta === 1 || delta === 11) return letter + (delta === 0 ? '' : delta === 1 ? '♯' : '♭')
    }
    return name(midi)
  }
  function interval(midi: number, long = false) {
    const d = degree(midi)
    if (d === 6 && scale.startsWith('Lydian')) return long ? 'sharp fourth' : '♯4'
    return (long ? intervals : degrees)[d]
  }
  return {root, tones, scale, steps, role, spell, interval, options}
}
export type Harmony = ReturnType<typeof harmony>

export function youtubeLink(value: string) {
  try {
    const url = new URL(value.trim().replace(/^(?!(?:https?:)?\/\/)/i, 'https://'))
    if (!['https:', 'http:'].includes(url.protocol)) return null
    const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '')
    const [,path,slug] = url.pathname.split('/')
    const id = host === 'youtu.be' ? path : ['youtube.com','youtube-nocookie.com'].includes(host) ?
      path === 'watch' ? url.searchParams.get('v') : ['shorts','embed','live'].includes(path) ? slug : '' : ''
    if (!id || !/^[\w-]{11}$/.test(id)) return null
    const time = url.searchParams.get('t') || url.searchParams.get('start') || url.hash.replace('#t=', '')
    const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(time)
    const start = match ? (+match[1] || 0) * 3600 + (+match[2] || 0) * 60 + (+match[3] || 0) : 0
    return {videoId: id, start}
  } catch { return null }
}
