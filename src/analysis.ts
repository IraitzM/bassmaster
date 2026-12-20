import { pc, position, qualities, roots, type Note, type Chord } from './music.ts'

export type Settings = { bpm?: number; beats: number; offset: number; split: boolean; lead: boolean }
export type Analysis = { bpm: number; key: string; chords: Chord[]; notes: Note[] }

const SIZE = 4096
const HOP = 0.04
const sin = Float64Array.from({length:SIZE/2},(_,i) => Math.sin(-2*Math.PI*i/SIZE))
const cos = Float64Array.from({length:SIZE/2},(_,i) => Math.cos(-2*Math.PI*i/SIZE))
const reverse = Uint16Array.from({length:SIZE},(_,i) => {
  let bits=0
  for (let k=1;k<SIZE;k*=2) { bits=bits*2+(i&1); i>>=1 }
  return bits
})

// Windowed, zero-padded real FFT. Parabolic peak interpolation below improves
// low-register resolution without losing the attacks of short bass notes.
function spectrum(x: Float32Array, start: number, window: Float64Array, re: Float64Array, im: Float64Array) {
  re.fill(0)
  im.fill(0)
  for (let i=0;i<window.length;i++) re[reverse[i]] = (x[start+i] || 0)*window[i]
  for (let half=1;half<SIZE;half*=2) {
    const stride = SIZE/(2*half)
    for (let i=0; i<SIZE; i+=2*half) {
      for (let j=i,k=0; j<i+half; j++,k+=stride) {
        const a = j+half
        const r = re[a]*cos[k]-im[a]*sin[k], v = re[a]*sin[k]+im[a]*cos[k]
        re[a]=re[j]-r; im[a]=im[j]-v
        re[j]+=r; im[j]+=v
      }
    }
  }
  for (let i=0;i<SIZE/2;i++) re[i]=Math.sqrt(re[i]*re[i]+im[i]*im[i])
}
type Frame = { midi: number; level: number; chroma: Float32Array; attack: number }
function features(re: Float64Array, rate: number, lead: boolean, last: Float64Array): Frame {
  const pitch = new Float64Array(96)
  const chroma = new Float32Array(12)
  let level=0,attack=0
  for (let i=Math.floor(35*SIZE/rate); i<Math.floor(1600*SIZE/rate);i++) {
    const v=re[i]
    attack+=Math.max(0,v-last[i])
    last[i]=v
    if (v<=re[i-1] || v<re[i+1] || v<0.015) continue
    const bin=i+0.5*(re[i+1]-re[i-1])/(2*v-re[i-1]-re[i+1])
    const exact=69+12*Math.log2(bin*rate/SIZE/440)
    const m=Math.round(exact)
    if (m<28 || m>91) continue
    pitch[m]=Math.max(pitch[m],v*(1-0.32*Math.abs(exact-m)))
    level=Math.max(level,v)
  }
  let best=0,midi=-1
  for (let m=28;m<=84;m++) {
    const amp=pitch[m]
    if (amp<level*0.065 || amp===0) continue
    if (m>=(lead?40:28) && m<=(lead?67:60)) {
      const salience=amp + (pitch[m+12] || 0)*0.45 + (pitch[m+19] || 0)*0.32
      const score=salience*(lead?1:Math.pow(0.975,Math.max(0,m-40)))
      if (score>best && amp>level*0.18) {best=score; midi=m}
    }
    // Downweight overtones and compress the contribution of very loud notes.
    const fundamental=(pitch[m-19] || 0)*0.28+(pitch[m-28] || 0)*0.12
    const weight=Math.sqrt(Math.max(0,amp-fundamental)/level)*(m>76?0.35:1)
    chroma[m%12]=Math.max(chroma[m%12],weight)
  }
  return {midi, level, chroma, attack}
}

function tempo(frames: Frame[]) {
  if (frames.length<100) return 100
  const onsets=frames.map(f=>Math.sqrt(f.attack))
  const mean=onsets.reduce((a,b)=>a+b)/onsets.length
  let best=-Infinity, bpm=100
  for (let lag=8;lag<=25;lag++) {
    let score=0
    for (let i=lag;i<onsets.length;i++)
      score+=(onsets[i]-mean)*(onsets[i-lag]-mean)
    const candidate=60/(lag*HOP)
    score*=1-0.28*Math.abs(Math.log2(candidate/108))
    if (score>best) {best=score; bpm=Math.round(candidate)}
  }
  // Estimate the fractional lag by testing beat phase coherence across the clip.
  let coherence=0, refined=bpm
  for (let candidate=Math.floor(bpm*0.945);candidate<=bpm*1.055;candidate++) {
    let a=0,b=0,c=0,d=0
    const omega=2*Math.PI*HOP*candidate/60
    for (let i=0;i<onsets.length;i++) {
      const strength=onsets[i]-mean, phase=omega*i
      a+=strength*Math.cos(phase); b+=strength*Math.sin(phase)
      c+=strength*Math.cos(2*phase); d+=strength*Math.sin(2*phase)
    }
    const power=a*a+b*b+0.5*(c*c+d*d)
    if (power>coherence) { coherence=power; refined=candidate }
  }
  return refined
}
function melody(frames: Frame[], threshold: number, duration: number) {
  const notes: Note[]=[]
  const raw=frames.map(f=>f.level>threshold?f.midi:-1)
  const stable=raw.map((m,i)=> i && raw[i-1]===raw[i+1] ? raw[i-1] : m)
  for (let i=0;i<frames.length;) {
    let end=i+1
    while (end<frames.length && stable[end]===stable[i]) {
      // A repeated pluck can have the same pitch on both sides of the attack.
      // Require a sustained level jump following a decay, not a single drum hit.
      if (end-i>=4 && stable[i]>=0 && end+2<frames.length && stable[end+2]===stable[i]) {
        const before=frames[end-1].level
        const rise=frames[end].level
        if (before<=frames[end-2].level*1.4 && rise>before*1.35 &&
            frames[end+1].level>before*2 && frames[end+2].level>before*1.75) { end++; break }
      }
      end++
    }
    const midi=stable[i]
    if (midi>=0 && end-i>=3) {
      const at=Math.max(0,(i-0.5)*HOP), until=Math.min(duration,(end-0.5)*HOP)
      const prev=notes.at(-1)
      if (prev?.midi===midi && at-prev.at-prev.duration>0.001 && at-prev.at-prev.duration<0.085)
        prev.duration=until-prev.at
      else notes.push({at,midi,string:position(midi),duration:until-at})
    }
    i=end
  }
  return notes
}
function chordMatch(c: number[]) {
  const max=Math.max(...c)
  if (max===0 || c.filter(x=>x>max*0.18).length<3) return 'N.C.'
  let best=0, symbol='N.C.'
  for (const q of ['', 'm', '7', 'm7', 'maj7', 'm7b5', 'dim', 'sus4']) {
    const shape=qualities[q]
    for (let r=0;r<12;r++) {
      const weights=shape.map(d=>c[(d+r)%12]/max)
      if (weights[0]<0.16 || weights[1]<0.12) continue
      const score=weights.reduce((a,b)=>a+b) - (shape.length-3)*0.40 +
        weights[0]*0.1 + (q==='sus4' || q==='dim' ? -0.07 : 0)
      if (score>best) {best=score; symbol=roots[r]+q}
    }
  }
  return symbol
}
function guessKey(chroma: number[]) {
  let best=0,key='Unknown'
  for (const [mode, profile] of [
    ['major',[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88]],
    ['minor',[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]],
  ] as const) {
    const mean=profile.reduce<number>((s,n)=>s+n,0)/12
    const norm=Math.sqrt(profile.reduce<number>((s,n)=>s+(n-mean)**2,0))
    for (let r=0;r<12;r++) {
      const score=chroma.reduce((s,n,i)=>s+n*(profile[pc(i-r)]-mean),0)/norm
      if (score>best) {best=score; key=roots[r]+' '+mode}
    }
  }
  return key
}

export function analyze(samples: Float32Array, sampleRate: number, settings: Settings,
  progress: (fraction:number)=>void=()=>{}): Analysis {
  const duration=samples.length/sampleRate
  const step=Math.max(1,Math.floor(sampleRate/6000))
  const rate=sampleRate/step
  const mono=new Float32Array(Math.floor(samples.length/step))
  for (let i=0;i<mono.length;i++) {
    let sum=0
    for (let j=0;j<step;j++) sum+=samples[i*step+j]
    mono[i]=sum/step
  }
  const len=Math.round(0.185*rate)
  const win=Float64Array.from({length:len},(_,i)=>0.5-0.5*Math.cos(i*2*Math.PI/(len-1)))
  const re=new Float64Array(SIZE),im=new Float64Array(SIZE),last=new Float64Array(SIZE/2)
  const frames: Frame[]=[]
  let peak=0
  for (let i=0;i*HOP<duration;i++) {
    spectrum(mono,Math.round(i*HOP*rate-len/2),win,re,im)
    const frame=features(re,rate,settings.lead,last)
    frames.push(frame)
    peak=Math.max(peak,frame.level)
    if (i%80===0) progress(i*HOP/duration)
  }
  if (peak<0.1) throw Error('No clear audio found. Check the volume and make sure tab audio is shared.')
  const bpm=settings.bpm || tempo(frames)
  const unit=60/bpm*settings.beats/(settings.split?2:1)
  const notes=melody(frames,peak*0.045,duration)
  const chords: Chord[]=[]
  const global=Array(12).fill(0)
  for (let at=settings.offset;at<duration-0.01;at+=unit) {
    const chroma=Array(12).fill(0)
    for (let i=Math.ceil(at/HOP);i<Math.min(frames.length,(at+unit)/HOP);i++) {
      const f=frames[i]
      if (f.level<peak*0.025) continue
      f.chroma.forEach((v,j)=> {
        global[j]+=v
        chroma[j]+=v*(j===pc(f.midi)?0.74:1)
      })
    }
    chords.push({at,symbol:chordMatch(chroma)})
  }
  return {bpm,notes,chords,key:guessKey(global)}
}
