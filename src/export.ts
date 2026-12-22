import { musicXML } from './musicxml.ts'
import { clock, harmony, strings, tuning, unknown, withOctave, type Session } from './music.ts'

export function csv(s:Session) {
  const starts=[...new Set([...s.chords,...s.notes].map(item=>item.at))].sort((a,b)=>a-b)
  const rows=starts.map(at=>{
    const n=s.notes.find(n=>n.at===at)
    const chord=s.chords.findLast(c=>c.at<=at) || unknown
    const end=s.chords.find(c=>c.at>at)?.at ?? s.duration
    const h=harmony(chord,s.notes.filter(n=>n.at>=chord.at && n.at<end),s.key)
    return [at.toFixed(3),n?.duration.toFixed(3),chord.symbol,h.root<0?'':h.spell(h.root)+' '+h.scale,
      n && withOctave(n.midi),n && strings[n.string],n && n.midi-tuning[n.string],
      n && h.root>=0?h.interval(n.midi):'',n && h.role(n.midi)].join(',')
  })
  return ['Seconds,Duration,Chord,Scale,Note,String,Fret,Degree,Role',...rows].join('\r\n')
}

export function textTab(s:Session) {
  const lines=[s.title, s.bpm+' BPM · '+s.beats+'/4 · '+s.key,'E A D G · Sixteenth-note grid','']
  const bar=60/s.bpm*s.beats
  for (let first=0;first*bar+s.offset<s.duration-0.0001;first+=4) {
    const rows=['  ',...strings.map(str=>str+' |')]
    const start=first*bar+s.offset
    lines.push(clock(start,2)+'  Bar '+(first+1))
    for (let i=0;i<4;i++) {
      const t=start+bar*i
      if (t>=s.duration-0.0001) break
      const length=s.beats*4*2
      const strings=tuning.map(()=>Array<string>(length).fill('-'))
      for (const n of s.notes.filter(n=>n.at>=t-1e-6 && n.at<t+bar-1e-6)) {
        const col=Math.min(length-2,2*Math.round((n.at-t)/bar*length/2))
        const fret=String(n.midi-tuning[n.string])
        strings[n.string].splice(col,fret.length,...fret)
      }
      const chord=s.chords.findLast(c=>c.at<t+0.00001)
      const changes=s.chords.filter(c=>c.at>t+0.00001 && c.at<t+bar-0.00001)
      rows[0]+=(' '+[chord?.symbol || '—', ...changes.map(c=>c.symbol)].join('  ')).padEnd(length+1)
      strings.forEach((v,j)=>rows[j+1]+=v.join('')+'|')
    }
    lines.push(...rows,'')
  }
  return lines.join('\n')
}
export function download(s:Session,format:'csv'|'txt'|'musicxml') {
  const formats={
    csv:[csv,'text/csv'], txt:[textTab,'text/plain'],
    musicxml:[musicXML,'application/vnd.recordare.musicxml+xml'],
  } as const
  const [serialize,type]=formats[format]
  const blob=new Blob([serialize(s)],{type})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=s.title.replace(/[^\w -]/g,'_')+'.'+format
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
