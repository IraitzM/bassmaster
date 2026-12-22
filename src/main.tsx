import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { AudioLines, BookOpen, Captions, Check, ChevronRight, Download, Ellipsis, ExternalLink, FileMusic, FileText, Keyboard, LibraryBig, ListMusic, Metronome, Music2, Plus, SlidersHorizontal, Trash2, Youtube } from 'lucide-react'
import { makeDemo } from './demo.ts'
import { clamp, clock, type Session, type Chord, type Note } from './music.ts'
import { usePlayback } from './usePlayback.ts'
import { Transport } from './Transport.tsx'
import { LeadSheet } from './LeadSheet.tsx'
import { Score } from './Score.tsx'
import { EditChord, EditNote, Help, Modal, Setup, Shortcuts } from './Dialogs.tsx'
import { Import } from './Import.tsx'
import { download } from './export.ts'
import * as store from './storage.ts'
import './style.css'

const demo=makeDemo()
type Dialog={ title:string; content:ReactNode }
type Current={s:Session; audio?:Blob}
const sources={demo:'Original study',youtube:'YouTube',file:'Audio file',tab:'Tab recording'}

function Cover({s}:{s:Session}) {
  if (s.source==='demo') return <img className="cover" src={COVER_ART} alt=""/>
  return <div className={'cover '+s.source}>{s.videoId?<Youtube/>:<AudioLines/>}</div>
}

function App() {
  const [current,setCurrent]=useState<Current>({s:demo.session,audio:demo.audio})
  const [sessions,setSessions]=useState<Session[]>([demo.session])
  const [dialog,setDialog]=useState<Dialog>()
  const [view,setView]=useState<'studio'|'sheet'|'library'>('studio')
  const library=view==='library'
  const [warning,setWarning]=useState('')
  const [notice,setNotice]=useState('')
  const [saving,setSaving]=useState(false)
  const {s,audio}=current
  const pause=useRef(()=>{})
  useEffect(()=>{
    store.sessions().then(items=>{
      setSessions(prev=>[...prev.filter(s=>!items.some(i=>i.id===s.id)),...items])
      const example=items.find(item=>item.id==='demo')
      if (example) setCurrent(cur=>cur.s.id==='demo'?{...cur,s:example}:cur)
    }).catch(()=>setWarning('Browser storage is unavailable. Sessions will only last until you close this page.'))
  },[])
  useEffect(()=>{
    if (!notice) return
    const id=setTimeout(()=>setNotice(''),2700)
    return ()=>clearTimeout(id)
  },[notice])
  function modal(title:string,content:ReactNode) {
    pause.current()
    setDialog({title,content})
  }
  function persist(session:Session,blob?:Blob) {
    setSessions(prev=>[session,...prev.filter(item=>item.id!==session.id)])
    setSaving(true)
    void store.save(session,blob).catch(()=>setWarning('This session could not be saved to browser storage. Export your edits before leaving.')).finally(()=>setSaving(false))
  }
  function update(session:Session) {
    const changed={...session,updated:Date.now()}
    setCurrent({...current,s:changed})
    persist(changed)
    setDialog(undefined)
  }
  function create(session:Session,blob?:Blob) {
    setDialog(undefined)
    setCurrent({s:session,audio:blob || (session.id===s.id?audio:undefined)})
    setView('studio')
    persist(session,blob)
    if (!session.videoId) setNotice(session.notes.length+' notes found. Check the draft in Edit.')
  }
  function add(link?:string) {
    modal('New session',<Import onCreate={create} link={link}/>)
  }
  async function load(item:Session,target:'studio'|'sheet'='studio') {
    if (item.id!==s.id) {
      const audio=item.id==='demo'?demo.audio:item.videoId?undefined:await store.recording(item.id).catch(()=>undefined)
      if (!audio && !item.videoId) {setWarning('Could not open the saved audio for this session.');return}
      setCurrent({s:item,audio})
    }
    setView(target)
  }
  function remove(item:Session) {
    modal('Delete session?',<div className="form"><p>Remove “{item.title}” and its saved audio and transcription from this browser?</p>
      <div className="actions"><button className="btn" onClick={()=>setDialog(undefined)}>Cancel</button>
        <button className="btn danger" onClick={async()=>{
          try {
            await store.remove(item.id)
            try {localStorage.removeItem('practice.'+item.id)} catch { /* No saved playhead. */ }
            setSessions(prev=>prev.filter(x=>x.id!==item.id))
            if (s.id===item.id) setCurrent({s:sessions.find(e=>e.id==='demo') || demo.session,audio:demo.audio})
          } catch {setWarning('This session could not be removed from browser storage.')}
          setDialog(undefined)
        }}>Delete session</button></div></div>)
  }
  function shortcuts(){modal('Keyboard shortcuts',<Shortcuts/>)}
  return <>
    <header>
      <div className="wrap topbar">
        <button className="brand" onClick={()=>setView('studio')}><img src={MARK} alt=""/>Bassmaster</button>
        <nav>
          <button aria-pressed={view==='studio'} onClick={()=>setView('studio')}><AudioLines/>Studio</button>
          <button aria-pressed={view==='sheet'} onClick={()=>setView('sheet')}><BookOpen/>Lead sheet</button>
          <button aria-pressed={library} onClick={()=>{pause.current();setView('library')}}><LibraryBig/>Library</button>
        </nav>
        <div className="head-actions">
          <button className="icon-btn" onClick={shortcuts} title="Keyboard shortcuts (?)"><Keyboard size={21}/></button>
          <button className="primary" onClick={()=>add()}><Plus size={18}/>New session</button>
        </div>
      </div>
    </header>
    <main className="wrap">
      {warning && <p className="notice" role="alert">{warning}</p>}
      {library?<div className="library">
        <h1>Library</h1>
        <p>Practice sessions and edits saved in this browser.</p>
        <div className="panel">
          {[...sessions].sort((a,b)=>b.updated-a.updated).map(item=><div key={item.id} className="library-row">
            <button onClick={()=>load(item)}><Cover s={item}/><span><b>{item.title}</b>
              <small>{sources[item.source]} · {clock(item.duration)} · {item.bpm} BPM</small></span>
              <ChevronRight size={18}/></button>
            <button className="library-sheet" aria-label={'Lead sheet for '+item.title} onClick={()=>load(item,'sheet')}><BookOpen size={16}/>Lead sheet</button>
            {item.source!=='demo' && <button className="icon-btn" title="Delete session" onClick={()=>remove(item)}><Trash2 size={17}/></button>}
          </div>)}
        </div>
      </div>:<Studio sheet={view==='sheet'} switchTo={v=>{setDialog(undefined);setView(v)}} key={s.id} s={s} audio={audio} open={modal} update={update} create={create} add={add}
        pausedRef={pause} dialog={!!dialog} shortcuts={shortcuts}/>}
      <div className="save-status">{saving?'Saving…':!warning && <><Check size={14}/>Saved locally</>}</div>
    </main>
    {dialog && <Modal title={dialog.title} close={()=>setDialog(undefined)}>{dialog.content}</Modal>}
    {notice && <div className="toast" role="status">{notice}</div>}
  </>
}

type StudioProps=Current & {
  sheet:boolean; switchTo:(view:'studio'|'sheet')=>void
  open:(title:string,content:ReactNode)=>void; update:(s:Session)=>void
  create:(s:Session,b?:Blob)=>void; add:(link?:string)=>void
  pausedRef:{current:()=>void};dialog:boolean;shortcuts:()=>void
}
function Studio({s,audio,sheet,switchTo,open,update,create,add,pausedRef,dialog,shortcuts}:StudioProps) {
  const p=usePlayback(s,audio,(duration,title)=>{
    const newTitle=s.title==='YouTube session' && title ? title:s.title
    if (Math.abs(s.duration-duration)>0.01 || newTitle!==s.title)
      update({...s,duration,title:newTitle})
  })
  pausedRef.current=p.pause
  function settings() {open('Session settings',<Setup s={s} save={update}/>)}
  function exportFile() {
    open('Export transcription',<div className="form">
      <button className="choice" onClick={()=>switchTo('sheet')}><BookOpen/><span>Lead sheet<small>MusicXML and printable score</small></span><ChevronRight/></button>
      <button className="choice" onClick={()=>download(s,'txt')}><FileText/><span>Bass tab<small>Plain text · Sixteenth-note grid</small></span><Download/></button>
      <button className="choice" onClick={()=>download(s,'csv')}><ListMusic/><span>Notes & harmony<small>CSV · Timing, fingerings, chords and scales</small></span><Download/></button>
    </div>)
  }
  function options() {
    open('Session options',<div className="form">
      <button className="choice" onClick={settings}><SlidersHorizontal/><span>Session settings<small>Title, tempo, meter and key</small></span><ChevronRight/></button>
      {s.source==='demo'?<button className="choice" onClick={()=>open('Restore original study?',<div className="form">
        <p>This will replace all your demo edits with the original score and settings.</p>
        <button className="primary" onClick={()=>update(demo.session)}>Restore study</button></div>)}>
        <FileMusic/><span>Restore original study<small>Reset the demo transcription</small></span><ChevronRight/></button> :
        <button className="choice" onClick={()=>s.videoId?capture():open('Analyze again',<Import existing={s} audio={audio} onCreate={create}/>)}>
          <AudioLines/><span>{s.videoId?'Transcribe tab audio':'Analyze again'}<small>{s.videoId?'Record a passage in a new session':'Rebuild the tab with a new tempo or range'}</small></span><ChevronRight/></button>}
    </div>)
  }
  const link=FILES_ONLY?'':'https://youtu.be/'+s.videoId+'?t='+Math.floor(p.time)
  function capture(){add(link)}
  function note(n:Note,existing=false) {
    open(existing?'Edit note':'Add note',<EditNote n={n} existing={existing} duration={s.duration} save={next=>{
      const notes=s.notes.filter(v=>v!==n && (!next || Math.abs(v.at-next.at)>0.001))
      if (next) notes.push(next)
      update({...s,notes:notes.sort((a,b)=>a.at-b.at)})
      if (next) p.seek(next.at)
    }}/>)
  }
  function chord(c:Chord,existing=false) {
    open(existing?'Edit chord':'Add chord',<EditChord c={c} existing={existing} duration={s.duration} save={next=>{
      const chords=s.chords.filter(v=>!(existing && Math.abs(v.at-c.at)<0.0001) && (!next || Math.abs(v.at-next.at)>0.001))
      if (next) chords.push(next)
      update({...s,chords:chords.sort((a,b)=>a.at-b.at)})
      if (next) p.seek(next.at)
    }}/>)
  }
  useEffect(()=>{
    const keydown=(e:KeyboardEvent)=>{
      if (dialog || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.matches?.('input,select,textarea')) return
      const {time,loop,seek,updateLoop,rates,rate,speed}=p
      const key=e.key.toLowerCase()
      switch(key) {
        case ' ': if ((e.target as HTMLElement)?.matches?.('button:focus-visible') && !(e.target as HTMLElement).matches('.play')) return
          p.toggle();break
        case 'arrowleft': case 'arrowright':seek(time+(e.shiftKey?0.1:5)*(key==='arrowleft'?-1:1));break
        case 'a': updateLoop({...loop,on:true,a:time});break
        case 'b': updateLoop({...loop,on:true,b:time});break
        case 'l': updateLoop({...loop,on:!loop.on});break
        case '[': case ']':speed(rates[clamp(rates.indexOf(rate)+(key===']'?1:-1),0,rates.length-1)]);break
        case '?':shortcuts(); break
        default:return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  })
  return <>
    <div className="track">
      <Cover s={s}/>
      <div className="track-info">
        <div><h1>{s.title}</h1>{s.source==='demo' && <span className="badge">Demo</span>}</div>
        <p>{s.source==='demo'?'Bassmaster Sessions':sources[s.source]}<i/>{s.source==='demo'?'Jazz fusion':s.videoId?'Video practice':'Draft transcription'}</p>
      </div>
      <button className="metadata" onClick={settings} title="Edit session settings">
        <span><Metronome/>{s.bpm} BPM</span><span><Music2/>{s.key}</span><span>{s.beats}/4</span>
      </button>
      <div className="session-actions">
        <button className="btn" onClick={exportFile} title="Export transcription"><Download/> <span>Export</span></button>
        <button className="icon-btn more" onClick={options} title="Session options"><Ellipsis size={21}/></button>
      </div>
    </div>
    {!FILES_ONLY && s.videoId && <div className="panel youtube">
      <div ref={p.container} className="embed"/>
      <div><h2><Captions/>Transcribe this solo</h2>
        <p>Use Edit to enter notes and chords as you listen. For automatic analysis, import your own audio file. Check both the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms</a> and your rights before recording.</p>
        <a href={link} target="_blank" rel="noreferrer">Open at {clock(p.time)} <ExternalLink size={14}/></a>
        <button className="primary" onClick={capture}><AudioLines size={17}/>Transcribe audio</button>
      </div>
    </div>}
    <Transport p={p} s={s} compact={sheet}/>
    {sheet?<LeadSheet s={s} p={p} studio={()=>switchTo('studio')}/>:
    <Score s={s} p={p} onNote={note} onChord={chord} setScale={(chord,scale)=>{
      update({...s,chords:s.chords.map(c=>c===chord?{...chord,scale}:c)})
    }} help={()=>open('Understanding harmony',<Help/>)}/>}
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
