import { useState, useRef, useEffect } from 'react'
import { AudioLines, ExternalLink, FileAudio, MonitorPlay, Square, Upload, Youtube } from 'lucide-react'
import { type Settings } from './analysis.ts'
import { waveBlob } from './audio.ts'
import { clock, youtubeLink, type Session } from './music.ts'

type Props = {
  onCreate:(s:Session,audio?:Blob)=>void
  link?:string
  existing?:Session
  audio?:Blob
}
const tabs=['YouTube','Audio file','Tab audio']
const captureSupport=()=>!!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder!=='undefined'
const limit=600
const baseSettings={beats:4,offset:0,split:false,lead:false}

export function Import({onCreate,link,existing,audio}:Props) {
  const [tab,setTab]=useState(FILES_ONLY?1:link?2:0)
  const [url,setUrl]=useState(link || '')
  const [title,setTitle]=useState(existing?.title || '')
  const [file,setFile]=useState<Blob|undefined>(audio)
  const [settings,setSettings]=useState<Settings>(existing?
    {...baseSettings,bpm:existing.bpm,offset:existing.offset,beats:existing.beats}:baseSettings)
  const [error,setError]=useState('')
  const [progress,setProgress]=useState<number>()
  const [recording,setRecording]=useState(false)
  const [elapsed,setElapsed]=useState(0)
  const [level,setLevel]=useState(0)
  const capture=useRef<MediaRecorder|null>(null)
  const worker=useRef<Worker|null>(null)
  const alive=useRef(true)
  const video=FILES_ONLY?null:youtubeLink(url)
  const source=tab===2?'tab':'file'
  const busy=progress!==undefined
  useEffect(()=>()=>{
    alive.current=false
    worker.current?.terminate()
    if (capture.current?.state==='recording') capture.current.stop()
  },[])
  function openVideo() {
    if (FILES_ONLY) return
    if (!video) { setError('Paste a video link from youtube.com or youtu.be.'); return }
    if (settings.offset>=Math.max(180,video.start+60)) {setError('Choose a downbeat close to the start of your passage.');return}
    onCreate({
      id:crypto.randomUUID(),title:title.trim() || 'YouTube session',source:'youtube',...video,
      duration:Math.max(180,video.start+60),bpm:settings.bpm || 100,beats:settings.beats,
      offset:settings.offset,key:'Unknown',notes:[],chords:[],peaks:[],updated:Date.now(),
    })
  }
  function fail(message:string) {
    setError(message)
    setProgress(undefined)
    worker.current?.terminate()
  }
  async function transcribe() {
    if (!file) return
    setError('')
    setProgress(0)
    try {
      if (file.size>200*1024*1024) throw Error('Select a file under 200 MB.')
      const context=new OfflineAudioContext(1,1,24000)
      const buffer=await context.decodeAudioData(await file.arrayBuffer())
      if (!alive.current) return
      if (buffer.duration>limit+1 || buffer.duration<0.5) throw Error('Choose a clip between half a second and 10 minutes long.')
      const samples=buffer.getChannelData(0).slice()
      for (let ch=1;ch<buffer.numberOfChannels;ch++) {
        const channel=buffer.getChannelData(ch)
        for (let i=0;i<samples.length;i++) samples[i]+=channel[i]
      }
      if (buffer.numberOfChannels>1) for (let i=0;i<samples.length;i++) samples[i]/=buffer.numberOfChannels
      let start=0
      if (!existing && tab===2) {
        const first=samples.findIndex(v=>Math.abs(v)>0.008)
        start=Math.max(0, first-720)
      }
      const mono=samples.subarray(start)
      const duration=mono.length/buffer.sampleRate
      if (settings.offset>=duration) throw Error('The first downbeat must be inside the clip.')
      const wav=existing?undefined:waveBlob(mono,buffer.sampleRate)
      const url=URL.createObjectURL(new Blob([ANALYZER_SCRIPT],{type:"text/javascript"}))
      const job=worker.current=new Worker(url)
      URL.revokeObjectURL(url)
      job.onmessage=({data})=>{
        if (!alive.current) return
        if (data.error) return fail(data.error)
        if (!data.result) return setProgress(Math.round(data.progress*100))
        job.terminate()
        onCreate({
          id:existing?.id || crypto.randomUUID(),title:title.trim() || (tab===2?'Tab recording':'New recording'),
          source:existing?.source || source,duration,offset:settings.offset,beats:settings.beats,
          updated:Date.now(),...data.result,
        },wav)
      }
      job.onerror=()=>fail('The audio analyzer could not start. Try opening the app in a recent desktop browser.')
      job.postMessage({samples:mono,rate:buffer.sampleRate,settings},[mono.buffer])
    } catch (e) {
      fail(e instanceof DOMException?'This audio format could not be decoded. Try WAV or MP3.':(e as Error).message)
    }
  }
  async function record() {
    if (FILES_ONLY) return
    setError('')
    let stream:MediaStream|undefined
    let ctx:AudioContext|undefined
    try {
      stream=await navigator.mediaDevices.getDisplayMedia({
        video:{displaySurface:'browser'},audio:true,
      })
      if (!alive.current) {stream.getTracks().forEach(t=>t.stop()); return}
      const audioTracks=stream.getAudioTracks()
      if (!audioTracks.length) throw Error('No audio shared. Select a browser tab and enable “Share tab audio”.')
      if (stream.getVideoTracks()[0]?.getSettings().displaySurface && stream.getVideoTracks()[0].getSettings().displaySurface!=='browser')
        throw Error('Select just the browser tab containing your music.')
      const audioStream=new MediaStream(audioTracks)
      const recorder=capture.current=new MediaRecorder(audioStream)
      const chunks:Blob[]=[]
      ctx=new AudioContext()
      void ctx.resume()
      const meter=ctx.createAnalyser()
      ctx.createMediaStreamSource(audioStream).connect(meter)
      const waveform=new Float32Array(meter.fftSize)
      const started=Date.now()
      const stop=()=>{ if (recorder.state==='recording') recorder.stop() }
      stream.getTracks().forEach(t=>t.addEventListener('ended',stop))
      recorder.ondataavailable=e=>{ if (e.data.size) chunks.push(e.data) }
      recorder.onstop=()=>{
        clearInterval(interval)
        stream?.getTracks().forEach(t=>t.stop())
        void ctx?.close()
        if (!alive.current) return
        setRecording(false)
        if (chunks.length) setFile(new Blob(chunks,{type:recorder.mimeType}))
        else setError('No audio was captured. Try sharing again.')
      }
      recorder.start(500)
      setFile(undefined)
      setElapsed(0)
      setRecording(true)
      const interval=setInterval(()=>{
        const seconds=(Date.now()-started)/1000
        setElapsed(seconds)
        meter.getFloatTimeDomainData(waveform)
        setLevel(Math.min(1,Math.max(...waveform)*2))
        if (seconds>=limit) stop()
      },100)
    } catch (e) {
      stream?.getTracks().forEach(t=>t.stop())
      void ctx?.close()
      setError(e instanceof DOMException?'Sharing did not start. Choose a tab with audio, or import a file.':(e as Error).message)
    }
  }
  function choose(f?:File) {
    if (!f) return
    setFile(f)
    setTitle(f.name.replace(/\.[a-z0-9]+$/i,''))
    setError('')
  }

  return <form className="import form" onSubmit={e=>{e.preventDefault(); if (!busy && !recording) {
    if (tab===0 && !existing) openVideo(); else void transcribe()
  }}}>
    {!existing && !FILES_ONLY && <div className="import-tabs">
      {tabs.map((t,i)=>{
        const Icon=[Youtube,FileAudio,MonitorPlay][i]
        return <button key={i} type="button" disabled={busy || recording} aria-pressed={i===tab}
          onClick={()=>{ if (i!==tab) {setTab(i);setFile(undefined);setError('')} }}><Icon size={18}/>{t}</button>
      })}
    </div>}
    {existing?<p>Rebuild the tab and chords from this recording. This replaces any note, chord and scale edits in the session.</p>:
      !FILES_ONLY && tab===0?<>
        <label>YouTube link<input autoFocus type="text" placeholder="https://www.youtube.com/watch?v=…" value={url} onChange={e=>{setUrl(e.target.value); setError('')}}/></label>
        <p>Open the video for playback and manual transcription. Follow the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms</a>. For automatic analysis, use an authorized local recording.</p>
        {video && <button className="btn" type="button" onClick={()=>{setTab(2);setError('')}}><MonitorPlay/>Tab audio · authorized sources only</button>}
        {location.protocol==='file:' && <p className="notice">For embedded YouTube playback, run the app on localhost. You can also use Tab audio from here.</p>}
      </>:FILES_ONLY || tab===1?<label className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault(); if (!busy) choose(e.dataTransfer.files[0])}}>
        <Upload/>{file?(file as File).name:'Choose a file or drop it here'}
        <small>WAV, MP3 or browser-supported audio · Up to 10 min</small>
        <input disabled={busy} type="file" accept="audio/*,video/mp4,video/webm" onChange={e=>choose(e.target.files?.[0])}/>
      </label>:<>
        <p>Pause {video?<a href={'https://youtu.be/'+video.videoId+'?t='+video.start} target="_blank" rel="noreferrer">your video <ExternalLink size={13}/></a>:'the video'} in another tab just before the solo. Choose that tab, enable <strong>Share tab audio</strong>, then play the passage. Return here to stop.</p>
        {!captureSupport()?<div className="notice">Tab audio is unavailable here. Try a desktop browser with tab sharing on localhost, or import an audio file.</div>:
          recording?<div className="recording">
            <span>● {clock(elapsed)}</span><meter min={0} max={1} value={level} aria-label="Audio level"/>
            <button type="button" className="btn" onClick={()=>capture.current?.stop()}><Square size={13} fill="currentColor"/>Stop</button>
          </div>:<button type="button" className="btn" disabled={busy} onClick={record}><MonitorPlay/>{file?'Record again · '+clock(elapsed)+' captured':'Share tab audio'}</button>}
        <small>Only audio is saved. Check permission from the platform and rights holders before recording. Browser access alone grants no music rights. Limit 10 minutes.</small>
      </>}
    {!recording && !busy && <>
      {!existing && <label>Session name<input placeholder="Optional" value={title} onChange={e=>setTitle(e.target.value)} maxLength={100}/></label>}
      <details open={!!existing}>
        <summary>{existing || tab!==0?'Analysis settings':'Beat grid'}</summary>
        <div className="fields">
          <label>Tempo (BPM)<input type="number" step="0.1" min="30" max="300" placeholder={tab===0 && !existing?'100':'Auto'} value={settings.bpm ?? ''} onChange={e=>setSettings({...settings,bpm:+e.target.value||undefined})}/></label>
          <label>Beats per bar<select value={settings.beats} onChange={e=>setSettings({...settings,beats:+e.target.value})}>{[2,3,4,5,6,7].map(n=><option key={n}>{n}</option>)}</select></label>
          <label>Downbeat (s)<input type="number" step=".001" min="0" required value={settings.offset} onChange={e=>setSettings({...settings,offset:+e.target.value})}/></label>
        </div>
        {(existing || tab!==0) && <div className="fields">
          <label>Solo range<select value={+settings.lead} onChange={e=>setSettings({...settings,lead:!!+e.target.value})}><option value={0}>Bass (E1–C4)</option><option value={1}>Higher (E2–G4)</option></select></label>
          <label>Detect chords<select value={+settings.split} onChange={e=>setSettings({...settings,split:!!+e.target.value})}><option value={0}>Every bar</option><option value={1}>Every half bar</option></select></label>
        </div>}
      </details>
      {(existing || tab!==0) && <small>Use recordings you have the right to transcribe. Check the notes and chords by ear.</small>}
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    {busy?<div className="progress">Analyzing audio… {progress}%<progress value={progress} max="100"/></div>:
      !recording && <button className="primary" type="submit" disabled={!existing && (tab===0?!url:!file)}>
        <AudioLines size={18}/>{existing?'Replace transcription':tab===0?'Open video':'Transcribe audio'}
      </button>}
  </form>
}
