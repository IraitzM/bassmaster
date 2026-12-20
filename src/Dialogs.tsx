import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Play, Trash2, X } from 'lucide-react'
import { audition } from './audio.ts'
import { chordInfo, clock, qualities, roots, strings, tuning, withOctave, type Chord, type Note, type Session } from './music.ts'

export function Modal({title,children,close}:{title:string;children:ReactNode;close:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current) close()}}>
    <div className="dialog-content">
      <div className="dialog-head"><h2>{title}</h2><button className="icon-btn" title="Close" onClick={close}><X size={20}/></button></div>
      {children}
    </div>
  </dialog>
}

export function Setup({s,save}:{s:Session;save:(s:Session)=>void}) {
  return <form className="form" onSubmit={e=>{
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    save({...s,title:String(fields.get('title')).trim() || s.title,bpm:Number(fields.get('bpm')),
      offset:Number(fields.get('offset')),beats:Number(fields.get('beats')),key:String(fields.get('key'))})
  }}>
    <label>Session name<input name="title" defaultValue={s.title} required maxLength={100}/></label>
    <div className="fields">
      <label>Tempo (BPM)<input name="bpm" defaultValue={s.bpm} type="number" step="0.1" min="30" max="300" required/></label>
      <label>Meter<select name="beats" defaultValue={s.beats}>{[2,3,4,5,6,7].map(n=><option key={n} value={n}>{n}/4</option>)}</select></label>
      <label>Downbeat (s)<input name="offset" defaultValue={s.offset} type="number" min="0" max={s.duration-0.1} step=".001" required/></label>
    </div>
    <label>Key<select name="key" defaultValue={s.key}><option>Unknown</option>
      {roots.flatMap(r=>['major','minor'].map(mode=><option key={r+mode}>{r+' '+mode}</option>))}
    </select></label>
    <p>These settings move the bar lines. Notes and chords keep their original timestamps.</p>
    <button className="primary">Save changes</button>
  </form>
}

export function EditNote({n,duration,existing,save}:{n:Note;duration:number;existing:boolean;save:(n?:Note)=>void}) {
  const [string,setString]=useState(n.string)
  const [fret,setFret]=useState(String(n.midi-tuning[n.string]))
  const midi=tuning[string]+Number(fret)
  return <form className="form" onSubmit={e=>{
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    const at=fields.get('at')===n.at.toFixed(3)?n.at:Number(fields.get('at'))
    save({at,string,midi,duration:Math.min(Number(fields.get('length')),duration-at)})
  }}>
    <div className="fields">
      <label>String<select value={string} onChange={e=>setString(+e.target.value)}>
        {strings.map((str,i)=><option key={str} value={i}>{str}</option>)}</select></label>
      <label>Fret<input type="number" min="0" max="24" required value={fret} onChange={e=>setFret(e.target.value)}/></label>
      <button className="btn audition" type="button" disabled={!fret || +fret<0 || +fret>24} onClick={()=>audition(midi)}><Play size={14}/>{withOctave(midi)}</button>
    </div>
    <div className="fields">
      <label>Start (seconds)<input name="at" defaultValue={n.at.toFixed(3)} min="0" max={Math.floor(duration*1000-1)/1000} step=".001" required type="number"/></label>
      <label>Duration (seconds)<input name="length" defaultValue={n.duration.toFixed(3)} type="number" min=".001" step=".001" required/></label>
    </div>
    <div className="actions">{existing && <button className="btn danger" type="button" onClick={()=>save()}><Trash2/>Delete</button>}
      <button className="primary">Save note</button></div>
  </form>
}
export function EditChord({c,duration,existing,save}:{c:Chord;duration:number;existing:boolean;save:(c?:Chord)=>void}) {
  const {root,quality}=chordInfo(c.symbol)
  return <form className="form" onSubmit={e=>{
    e.preventDefault()
    const fields=new FormData(e.currentTarget)
    const symbol=String(fields.get('root'))+String(fields.get('quality'))
    const at=fields.get('at')===c.at.toFixed(3)?c.at:Number(fields.get('at'))
    save({at,symbol,scale:symbol===c.symbol?c.scale:undefined})
  }}>
    <div className="fields">
      <label>Root<select name="root" defaultValue={roots[root] || 'C'}>{roots.map(r=><option key={r}>{r}</option>)}</select></label>
      <label>Quality<select name="quality" defaultValue={quality}>{Object.keys(qualities).map(q=>
        <option value={q} key={q}>{q || 'Major'}</option>)}</select></label>
      <label>Start (s)<input name="at" defaultValue={c.at.toFixed(3)} type="number" step=".001" min="0" required max={Math.floor(duration*1000-1)/1000}/></label>
    </div>
    <p>This chord applies from {clock(c.at,2)} until the next change.</p>
    <div className="actions">{existing && <button type="button" className="btn danger" onClick={()=>save()}><Trash2/>Delete</button>}
      <button className="primary">Save chord</button></div>
  </form>
}

export function Help() {
  return <div className="help form">
    <p>Scales are suggestions based on the chord, key and phrase. Select the scale name to audition alternatives on the fretboard. Several scales can fit the same notes.</p>
    <p><strong className="tone">Chord tones</strong> form the harmony. Try landing on the third or seventh when the chord changes.</p>
    <p><strong className="scale">Scale tones</strong> connect chord tones or add color. Listen for which notes the player holds.</p>
    <p><strong className="outside">Outside notes</strong> can lead into a chord tone by a half step. They can also indicate a transcription error.</p>
    <p>Click a fret to hear its pitch. The tab uses standard four-string tuning. Fingerings are suggestions.</p>
  </div>
}

export function Shortcuts() {
  const keys=[['Play or pause','Space'],['Jump 5 seconds','← / →'],['Step 0.1 seconds','Shift + ← / →'],['Set loop start or end','A / B'],['Toggle loop','L'],['Slow down or speed up','[ / ]'],['Keyboard shortcuts','?']]
  return <div className="shortcuts">{keys.map(([action,key])=><div key={key}>{action}<kbd>{key}</kbd></div>)}</div>
}
