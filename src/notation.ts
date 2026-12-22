import { chordInfo, clamp, harmony, name, pc, roots, type Note, type Session } from './music.ts'

// A tick is one sixteenth. Keep quantization separate from the recorded timestamps.
export type WrittenPitch = {step:string; alter:number; octave:number; line:number}
export type Event = {
  tick:number; length:number; note?:Note; pitch?:WrittenPitch
  incoming:boolean; outgoing:boolean; accidental?:number
}
export type Bar = {
  number:number; time:number; end:number; ticks:number
  chords:{tick:number; symbol:string}[]; events:Event[]
}
export type Sheet = {
  bars:Bar[]; fifths:number; mode:string; dropped:number; first:number
}
const letters='CDEFGAB'
const natural=[0,2,4,5,7,9,11]
const majorFifths=[0,-5,2,-3,4,-1,6,1,-4,3,-2,5]
const minorFifths=[-3,4,-1,6,1,-4,3,-2,5,0,-5,2]
export function signature(fifths:number) {
  return (fifths<0?'BEADGCF':'FCGDAEB').slice(0,Math.abs(fifths))
}
function pitchOf(midi:number,fifths:number,spelling?:string):WrittenPitch {
  const scale=signature(fifths)
  let index=natural.findIndex((v,i)=>pc(v+(scale.includes(letters[i])?Math.sign(fifths):0))===pc(midi))
  if (index<0) index=letters.indexOf((spelling || name(midi,fifths>0))[0])
  const alter=pc(midi-natural[index]+6)-6
  // Electric bass sounds one octave below its written pitch.
  const octave=(midi-natural[index]-alter)/12
  return {step:letters[index],alter,octave,line:octave*7+index-18}
}

function rhythm(at:number,left:number) {
  // Break offbeat durations at beats, spelling the remainder with ties.
  if (at%4) left=Math.min(left,4-at%4)
  else if (at%8 && left>4) left=4
  return [16,12,8,6,4,3,2,1].find(n=>n<=left)!
}

export function notate(s:Session):Sheet {
  const mode=s.key.endsWith('minor')?'minor':'major'
  const fifths=(mode==='minor'?minorFifths:majorFifths)[roots.indexOf(s.key.split(' ')[0])] ?? 0
  const seconds=15/s.bpm, size=s.beats*4
  const tick=(t:number)=>Math.round((t-s.offset)/seconds)
  const total=Math.max(1,tick(s.duration))
  const earliest=Math.min(0,tick(s.notes[0]?.at ?? s.offset),tick(s.chords[0]?.at ?? s.offset))
  const lead=Math.max(tick(0),earliest)
  let first=Math.floor(lead/size), last=Math.ceil(total/size)-1
  const bars:Bar[]=[]
  const result={bars,fifths,mode,dropped:0,first}
  if (!s.notes.length && !s.chords.length) return result

  // Long videos often have a short solo somewhere in the middle.
  if (s.videoId) {
    const start=Math.min(s.notes[0]?.at ?? Infinity,s.chords[0]?.at ?? Infinity)
    const n=s.notes.at(-1)
    const end=Math.max(n?n.at+n.duration:0,s.chords.at(-1)?.at ?? 0)
    first=Math.max(first,Math.floor(Math.min(total-1,tick(start))/size))
    last=Math.min(last,Math.floor(Math.max(tick(end)-1,tick(s.chords.at(-1)?.at ?? start),tick(n?.at ?? start))/size))
    result.first=first
  }
  const low=Math.max(first*size,tick(0))
  const changes=new Map<number,string>()
  for (const c of s.chords) changes.set(clamp(tick(c.at),low,total-1),c.symbol)
  const starts=new Map<number,Note>()
  for (const note of s.notes) {
    const at=clamp(tick(note.at),low,total-1)
    if (starts.has(at)) result.dropped++
    else starts.set(at,note)
  }
  const attacks=[...starts.entries()]
  const held=new Map<number,{note:Note;pitch:WrittenPitch}>()
  let ci=-1, spell:((midi:number)=>string)|undefined
  for (let i=0;i<attacks.length;i++) {
    const [at,n]=attacks[i]
    const next=attacks[i+1]?.[0] ?? total
    // Close brief articulation gaps to avoid a forest of tiny rests.
    const rawEnd=(n.at+n.duration-s.offset)/seconds
    const gap=Math.min(1.25,Math.max(0.7,(next-at)*0.32))
    const end=clamp(next-rawEnd<gap?next:Math.round(rawEnd),at+1,next)
    while (ci+1<s.chords.length && s.chords[ci+1].at<=n.at+0.00001) {
      const chord=s.chords[++ci]
      spell=chordInfo(chord.symbol).root<0?undefined:harmony(chord,[],s.key).spell
    }
    const value={note:n,pitch:pitchOf(n.midi,fifths,spell?.(n.midi))}
    for(let k=at;k<end;k++) held.set(k,value)
  }

  let symbol=''
  for (let bar=first;bar<=last;bar++) {
    const from=Math.max(low,bar*size), to=Math.min(total,(bar+1)*size)
    const number=bar+1
    const time=Math.max(0,s.offset+from*seconds)
    const end=to===total?s.duration:s.offset+to*seconds
    const b:Bar={number,time,end,ticks:to-from,events:[],chords:[]}
    for (let k=from;k<to;k++) {
      if (changes.has(k)) symbol=changes.get(k)!
      if ((k===from || changes.has(k)) && symbol) b.chords.push({tick:k-from,symbol})
    }
    const alters=new Map<number,number>()
    for (let at=from;at<to;) {
      const current=held.get(at)
      let finish=at+1
      while (finish<to && held.get(finish)===current) finish++
      const length=rhythm(at-bar*size,finish-at)
      const event:Event={tick:at-from,length,...current,
        incoming:!!current && held.get(at-1)===current,
        outgoing:!!current && held.get(at+length)===current}
      if (current && !event.incoming) {
        const {step,line,alter}=current.pitch
        const previous=alters.get(line) ?? (signature(fifths).includes(step)?Math.sign(fifths):0)
        if (previous!==alter) event.accidental=alter
        alters.set(line,alter)
      }
      b.events.push(event)
      at+=length
    }
    bars.push(b)
  }
  return result
}
