import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Guitar, Layers, Lightbulb, ListMusic, Pencil, Plus, ZoomIn, ZoomOut } from 'lucide-react'
import { audition } from './audio.ts'
import { clamp, clock, harmony, pc, strings, tuning, unknown, withOctave, type Chord, type Harmony, type Note, type Session } from './music.ts'
import type { Playback } from './usePlayback.ts'

export function Segments({items,value,select}:{items:string[];value:string;select:(value:string)=>void}) {
  return <div className="segment">{items.map(label=>
    <button key={label} aria-pressed={value===label} onClick={()=>select(label)}>{label}</button>)}</div>
}

type Props={
  s:Session; p:Playback; onNote:(n:Note,existing?:boolean)=>void; onChord:(c:Chord,existing?:boolean)=>void
  setScale:(chord:Chord,scale:string)=>void; help:()=>void
}
export function Score({s,p,onNote,onChord,setScale,help}:Props) {
  const [mode,setMode]=useState('Tab')
  const [edit,setEdit]=useState(false)
  const [zoom,setZoom]=useState(false)
  const [small,setSmall]=useState(innerWidth<=700)
  useEffect(()=>{
    const resize=()=>setSmall(innerWidth<=700)
    window.addEventListener('resize',resize)
    return ()=>window.removeEventListener('resize',resize)
  },[])
  const pageSize=(small?2:4)/(zoom?2:1)
  const bar=60/s.bpm*s.beats
  const total=Math.max(1,Math.ceil((s.duration-s.offset)/bar-0.00001))
  const time=Math.min(p.time,s.duration-0.000001)
  const current=clamp(Math.floor((time-s.offset)/bar+1e-8),0,total-1)
  const first=Math.floor(current/pageSize)*pageSize, end=Math.min(first+pageSize,total)
  const atBar=(idx:number)=>idx*bar+s.offset
  const chordAt=(t:number)=>s.chords.findLast(c=>c.at<=t+0.00001)
  // Group the notes once per score change, outside the playback timer.
  const contexts=useMemo(()=>{
    const map=new Map<Chord,Harmony>()
    let cursor=0
    for (const [index,c] of s.chords.entries()) {
      while (cursor<s.notes.length && s.notes[cursor].at<c.at) cursor++
      const from=cursor, until=s.chords[index+1]?.at ?? s.duration
      while (cursor<s.notes.length && s.notes[cursor].at<until) cursor++
      map.set(c,harmony(c,s.notes.slice(from,cursor),s.key))
    }
    map.set(unknown,harmony(unknown,[],s.key))
    return map
  },[s])
  const info=(c:Chord)=>contexts.get(c)!
  const chord=chordAt(time) || unknown
  const h=info(chord)
  const active=s.notes.findLast(n=>time>=n.at && time<n.at+n.duration)
  const next=s.notes.find(n=>n.at>time)
  const start=atBar(current)
  const newChord=()=>onChord({at:Math.max(0,Math.min(time,s.duration-0.001)),symbol:chord.symbol==='N.C.'?'C':chord.symbol})
  const addPosition=(fraction:number)=>clamp((fraction-0.082)/0.91,0,0.999)
  const x=(v:number)=>8.2+v*91+'%'
  return <>
    <div className="study">
      <section className="panel score">
        <div className="panel-head">
          <h2><ListMusic/>Transcription</h2>
          <div className="tools">
            <Segments items={['Tab','Notes']} value={mode} select={setMode}/>
            <button className="icon-btn zoom" title={zoom?'Show more bars':'Zoom in'} onClick={()=>setZoom(!zoom)}>{zoom?<ZoomOut/>:<ZoomIn/>}</button>
            <button className="btn compact" aria-label={edit?'Finish editing':'Edit'} aria-pressed={edit} onClick={()=>{p.pause(); setEdit(!edit)}}>{edit?<Check/>:<Pencil/>}{edit?'Done':'Edit'}</button>
          </div>
        </div>
        {edit && <div className="editing">
          <span>Select a note or chord to edit it. Click a string to add a note.</span>
          <button className="link" onClick={newChord}><Plus size={14}/>Chord at {clock(p.time,1)}</button>
        </div>}
        <div className="score-body">
          <div className="staff-label">{strings.map(str=><span key={str}>{str}</span>)}</div>
          {Array.from({length:end-first},(_,i)=>{
            const idx=i+first, from=atBar(idx),until=atBar(idx+1)
            const changes=[from,...s.chords.map(c=>c.at).filter(t=>t>from+0.00001 && t<until-0.00001)]
            const notes=s.notes.filter(n=>n.at>=from-1e-6 && n.at<until-1e-6)
            return <div className={'measure '+(idx===current?'now':'')} key={idx}>
              <div className="chords">{changes.map((at,k)=>{
                const c=chordAt(at)
                const on=idx===current && time>=at && time<(changes[k+1]??until)
                const exact=c && Math.abs(c.at-at)<0.00001
                return <button key={at} className={on?'sounding':''}
                  title={edit?'Edit chord':('Go to '+clock(at,2))}
                  onClick={()=>{
                    if (edit || !c || c.symbol==='N.C.') onChord({at,symbol:c?.symbol ?? 'C',scale:c?.scale},!!exact)
                    else p.seek(at)
                  }}>
                  {k===0 && <small>{idx+1}</small>}<span>{c && c.symbol!=='N.C.' ? c.symbol : '+ Chord'}</span>
                </button>
              })}</div>
              <div className={'staff '+(edit?'adding':'')} onClick={e=>{
                const rect=e.currentTarget.getBoundingClientRect()
                const fraction=addPosition((e.clientX-rect.left)/rect.width)
                const t=from+fraction*bar
                if (t>=s.duration) return
                if (!edit) {p.seek(t);return}
                const row=clamp(Math.floor((e.clientY-rect.top)/rect.height*4),0,3)
                const grid=bar/(s.beats*4)
                const at=from+Math.min(s.beats*4-1,Math.round((t-from)/grid))*grid
                onNote({at,string:row,midi:tuning[row]+5,duration:Math.min(2*grid,s.duration-at)})
              }}>
                {Array.from({length:s.beats-1},(_,b)=><i key={b} style={{left:x((b+1)/s.beats)}}/>)}
                {strings.map(str=><div key={str} className="string"/>)}
                {idx===current && time>=start && <div className="cursor" style={{left:x((time-start)/bar)}}/>}
                {notes.map(n=>{
                  const c=chordAt(n.at) || unknown
                  const context=c===chord?h:info(c)
                  const role=context.role(n.midi)
                  return <button className={'note '+role+(active===n?' current':'')} key={n.at+'-'+n.string}
                    style={{left:x((n.at-from)/bar),top:(n.string+0.5)*25+'%'}}
                    title={withOctave(n.midi)+' · '+strings[n.string]+' string, fret '+(n.midi-tuning[n.string])+' · '+clock(n.at,2)}
                    onClick={e=>{
                      e.stopPropagation()
                      if (edit) onNote(n,true)
                      else {p.seek(n.at); if (!p.playing) audition(n.midi)}
                    }}>
                    {mode==='Tab'?n.midi-tuning[n.string]:context.spell(n.midi)}
                  </button>
                })}
              </div>
            </div>
          })}
        </div>
        <div className="score-footer">
          <div className="legend">
            <span className="tone">Chord tone</span><span className="scale">Scale tone</span><span className="outside">Outside</span>
          </div>
          <div className="pager">
            <button className="icon-btn" disabled={first===0} title="Previous bars" onClick={()=>p.seek(atBar(first-pageSize))}><ChevronLeft/></button>
            {first+1===end?'Bar '+end:'Bars '+(first+1)+'–'+end}
            <button className="icon-btn" disabled={end>=total} title="Next bars" onClick={()=>p.seek(atBar(end))}><ChevronRight/></button>
          </div>
        </div>
      </section>
      <section className="panel harmony">
        <div className="panel-head">
          <h2><Layers/>Harmony</h2>
          <button className="icon-btn" title="How to read harmony" onClick={help}><CircleHelp/></button>
        </div>
        {h.root<0 ? <div className="no-harmony">
          <p>Set a chord to see compatible scales and color the solo notes.</p>
          <button className="btn" onClick={()=>onChord({at:start,symbol:'C'})}><Plus/>Add chord</button>
        </div> : <>
          <div className="mapping">
            <button title="Edit chord" onClick={()=>onChord(chord,true)}>{chord.symbol}</button>
            <ArrowRight size={19}/>
            <label>{h.spell(h.root)} {h.scale}<ChevronDown size={16}/>
              <select aria-label="Compare scales" value={chord.scale || ''} onChange={e=>setScale(chord,e.target.value)}>
                <option value="">Suggested · {h.options[0]?.label}</option>
                {h.options.map(opt=><option key={opt.label} value={opt.label}>{h.spell(h.root)} {opt.label} · {opt.matched} notes fit</option>)}
              </select>
            </label>
          </div>
          <div className="scale-row">{h.steps.map(step=>{
            const m=h.root+step
            return <button key={step} onClick={()=>audition(36+h.root+step)}
              className={h.role(m)+(active && pc(active.midi)===pc(m)?' selected':'')} title={'Play '+h.spell(m)}>
              <b>{h.spell(m)}</b><small>{h.interval(m)}</small></button>
          })}</div>
          <div className="insight"><Lightbulb size={17}/><span>
            {active ? <><strong className={h.role(active.midi)}>{h.spell(active.midi)}</strong>
              {h.role(active.midi)==='outside' ? ' is outside '+h.scale+(next && Math.abs(next.midi-active.midi)===1 ?
                 '. Hear it move a half step to '+h.spell(next.midi)+'.' : '. Try resolving to a chord tone.') :
                ' is the '+h.interval(active.midi,true)+' of '+chord.symbol+(h.role(active.midi)==='tone' ? ', a chord tone.' : ', a scale tone.')}
            </> : <>Target {h.tones.map(i=>h.spell(h.root+i)).join(', ')} over {chord.symbol}.</>}
          </span></div>
        </>}
      </section>
    </div>
    <Fretboard h={h} active={active}/>
  </>
}

function Fretboard({h,active}:{h:Harmony;active?:Note}) {
  const [view,setView]=useState('Notes')
  const [onlyChord,setOnlyChord]=useState(false)
  const [range,setRange]=useState('auto')
  const start=range==='auto'?(active && active.midi-tuning[active.string]>12?12:0):+range
  return <section className="panel fretboard">
    <div className="panel-head">
      <h2><Guitar/>Fretboard</h2>
      <div className="tools">
        <label className="check"><input type="checkbox" checked={onlyChord} onChange={e=>setOnlyChord(e.target.checked)}/>Chord tones only</label>
        <Segments items={['Notes','Intervals']} value={view} select={setView}/>
        <label className="fret-range">{start}–{start+12}<ChevronDown size={14}/>
          <select aria-label="Fret range" value={range} onChange={e=>setRange(e.target.value)}>
            <option value="auto">Follow solo</option><option value={0}>Frets 0–12</option><option value={12}>Frets 12–24</option>
          </select>
        </label>
      </div>
    </div>
    <div className="neck-wrap">
      <div className="neck">
        {Array.from({length:13},(_,i)=>{
          const fret=i+start
          const inlay=[3,5,7,9].includes(i)
          return <div key={i} className={'fret '+(i===0?'nut':'')}>
            {inlay && <i/>}{i===12 && <><i/><i/></>}
            {tuning.map((open,j)=>{
              const midi=open+fret
              const lit=active?.midi===midi && active.string===j
              const role=h.role(midi)
              const visible=lit || (onlyChord?role==='tone':role==='scale'||role==='tone')
              return <button key={open} className={role+(lit?' selected':'')} title={withOctave(midi)+' · '+strings[j]+' string, fret '+fret} onClick={()=>audition(midi)}>
                {visible && <b>{view==='Notes' || h.root<0?h.spell(midi):h.interval(midi)}</b>}
              </button>
            })}
            <small>{fret}</small>
          </div>
        })}
      </div>
    </div>
  </section>
}
