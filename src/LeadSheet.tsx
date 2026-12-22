import { useEffect, useMemo, useRef, useState } from 'react'
import { AudioLines, Download, Printer } from 'lucide-react'
import { notate } from './notation.ts'
import { Staff } from './Staff.tsx'
import { Segments } from './Score.tsx'
import type { Session } from './music.ts'
import type { Playback } from './usePlayback.ts'
import { download } from './export.ts'
import './sheet.css'

function columns() {
  return innerWidth<510?1:innerWidth<830?2:4
}
export function LeadSheet({s,p,studio}:{s:Session;p:Playback;studio:()=>void}) {
  const sheet=useMemo(()=>notate(s),[s])
  const [mode,setMode]=useState(s.notes.length?'Solo + chords':'Chords only')
  const [count,setCount]=useState(columns)
  const paper=useRef<HTMLElement>(null)
  const current=sheet.bars.findLast(b=>b.time<=p.time && p.time<b.end)
  useEffect(()=>{
    const resize=()=>setCount(columns())
    const print=()=>setCount(4)
    window.addEventListener('resize',resize)
    window.addEventListener('beforeprint',print)
    window.addEventListener('afterprint',resize)
    return ()=>{
      window.removeEventListener('resize',resize)
      window.removeEventListener('beforeprint',print)
      window.removeEventListener('afterprint',resize)
    }
  },[])
  useEffect(()=>{
    if (!current) return
    const el=paper.current?.querySelector<SVGGElement>('[data-bar="'+current.number+'"]')
    el?.classList.add('at-playhead')
    if (p.playing && el) {
      const bounds=el.getBoundingClientRect()
      if (bounds.bottom>innerHeight-30 || bounds.top<95) el.scrollIntoView?.({block:'center'})
    }
    return ()=>el?.classList.remove('at-playhead')
  },[current,mode,count,p.playing])
  const print=()=>{
    p.pause()
    setCount(4)
    requestAnimationFrame(()=>{window.print();setCount(columns())})
  }
  function select(target:EventTarget) {
    const time=(target as Element).closest<SVGElement>('[data-time]')?.dataset.time
    if (time!==undefined) p.seek(+time)
  }
  if (!sheet.bars.length) return <section className="panel blank-sheet">
    <h2>This session has no notes or chords yet.</h2>
    <p>Use Edit in Studio to enter the solo or add chord changes. Your lead sheet will update automatically.</p>
    <button className="primary" onClick={studio}><AudioLines size={17}/>Open Studio</button>
  </section>
  return <section className="sheet-view">
    <div className="sheet-actions">
      <Segments items={['Solo + chords','Chords only']} value={mode} select={setMode}/>
      <div>
        <button className="btn" onClick={()=>download(s,'musicxml')} title="Download the full score as MusicXML"><Download/>MusicXML</button>
        <button className="btn" onClick={print}><Printer/>Print / PDF</button>
      </div>
    </div>
    {sheet.dropped>0 && <p className="notice">{sheet.dropped} overlapping {sheet.dropped===1?'attack was':'attacks were'} omitted on the sixteenth-note grid. Check the original timing in Studio.</p>}
    <article className="paper" ref={paper} aria-label="Lead sheet"
      onClick={e=>select(e.target)} onKeyDown={e=>{
        if(e.key==='Enter'||e.key===' ') { e.stopPropagation();e.preventDefault();select(e.target) }
      }}>
      <div className="paper-heading">
        <h2>{s.title}</h2>
        <div><span>♩ = {s.bpm}</span><span>{s.key==='Unknown'?'':s.key}</span><span>{mode==='Chords only'?'Chord chart':'Electric bass'}</span></div>
      </div>
      <Staff sheet={sheet} beats={s.beats} count={count} slashes={mode==='Chords only'}/>
    </article>
    <p className="sheet-hint">Select a bar to seek. Edit the transcription in Studio. MusicXML includes the full bass part and harmony.</p>
  </section>
}
