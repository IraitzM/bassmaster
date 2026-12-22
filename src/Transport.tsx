import { useMemo, useRef, type PointerEvent } from 'react'
import { ChevronDown, Gauge, Pause, Play, Repeat2, RotateCcw, RotateCw, SkipBack, Volume2, VolumeX } from 'lucide-react'
import { clamp, clock, parseTime, type Session } from './music.ts'
import type { Playback } from './usePlayback.ts'

function Wave({p,s}:{p:Playback;s:Session}) {
  const {duration,peaks}=s
  const {time,loop,seek,updateLoop}=p
  const drag=useRef<'a'|'b'|'seek'|null>(null)
  function move(e:PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    const box=e.currentTarget.getBoundingClientRect()
    const value=clamp((e.clientX-box.left)/box.width,0,1)*duration
    if (drag.current==='seek') seek(value)
    else if (drag.current==='a') updateLoop({...loop,a:Math.min(value,loop.b-0.2)})
    else updateLoop({...loop,b:Math.max(value,loop.a+0.2)})
  }
  const pos=(n:number)=>100*n/duration+'%'
  const bars=useMemo(()=>{
    if (!peaks.length) return null
    const count=360
    const path=Array.from({length:count},(_,i)=>{
      const h=clamp(0.7+Math.max(...peaks.slice(i*5,i*5+5))*49,1,49)
      return 'M'+(i+0.5)+' '+(50-h).toFixed(2)+'v'+(h*2).toFixed(2)
    }).join('')
    return <svg viewBox="0 0 360 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={path} stroke="currentColor" strokeWidth=".66" strokeLinecap="round" />
    </svg>
  },[peaks])
  return <div className="wave-area">
    <div className="wave" role="slider" aria-label="Seek" tabIndex={0} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={time} aria-valuetext={clock(time,1)}
      onPointerDown={e=>{
        if (e.button!==0) return
        const handle=(e.target as HTMLElement).closest<HTMLElement>('[data-handle]')
        drag.current=handle?.dataset.handle as 'a'|'b' || 'seek'
        e.currentTarget.setPointerCapture(e.pointerId)
        if (!handle) move(e)
      }}
      onPointerMove={move} onLostPointerCapture={()=>drag.current=null} onPointerUp={()=>drag.current=null}>
      <div className="sound">{bars}</div>
      <div className="sound elapsed" style={{clipPath:'inset(0 '+pos(duration-time)+' 0 0)'}}>{bars}</div>
      {loop.on && <div className="sound selected" style={{clipPath:'inset(0 '+pos(duration-loop.b)+' 0 '+pos(loop.a)+')'}}>{bars}</div>}
      {loop.on && <div className="region" style={{left:pos(loop.a),width:pos(loop.b-loop.a)}}>
        <div data-handle="a" className="handle left" title="Drag loop start"><b>A</b></div>
        <div data-handle="b" className="handle right" title="Drag loop end"><b>B</b></div>
      </div>}
      <div className="cursor" style={{left:pos(time)}}/>
    </div>
    <div className="timestamps">{Array.from({length:13},(_,i)=><span key={i} style={{left:i*100/12+'%'}}>{clock(i*duration/12,duration<12?1:0)}</span>)}</div>
  </div>
}

export function Transport({s,p,compact}:{s:Session;p:Playback;compact?:boolean}) {
  const {volume,playing,loop,time}=p
  const lastVolume=useRef(0.8)
  const controls=(['a','b'] as const).map(key=>
    <label key={key} className="loop-value">
      <button title={'Set '+key.toUpperCase()+' at playhead'} onClick={()=>{
        p.updateLoop({...loop,[key]:time,on:true})
      }}>{key.toUpperCase()}</button>
      <input aria-label={key==='a'?'Loop start':'Loop end'} key={clock(loop[key],2)} defaultValue={clock(loop[key],2)}
        onFocus={e=>e.target.select()}
        onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur()}}
        onBlur={e=>{
          const value=parseTime(e.target.value)
          e.target.value=clock(loop[key],2)
          if (Number.isFinite(value) && value!==parseTime(clock(loop[key],2))) p.updateLoop({...loop,[key]:value,on:true})
        }}/>
    </label>)
  return <section className={'panel player'+(compact?' sheet-player':'')} aria-label="Audio player">
    {!compact && <Wave p={p} s={s}/>}
    <div className="controls">
      <div className="transport">
        <button className="icon-btn" title="Back to start" onClick={()=>p.seek(loop.on?loop.a:0)}><SkipBack fill="currentColor" size={18}/></button>
        <button className="icon-btn skip" title="Back 5 seconds" onClick={()=>p.seek(time-5)}><RotateCcw size={21}/><small>5</small></button>
        <button className="play" disabled={!p.ready} aria-label={playing?'Pause':'Play'} title={playing?'Pause (Space)':'Play (Space)'} onClick={p.toggle}>{playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
        <button className="icon-btn skip" title="Forward 5 seconds" onClick={()=>p.seek(time+5)}><RotateCw size={21}/><small>5</small></button>
        <div className="time"><span>{clock(time,2)}</span><em>/</em>{clock(s.duration)}</div>
      </div>
      <div className="modifiers">
        <label className="control speed"><Gauge size={17}/>{p.rate}×<ChevronDown size={14}/>
          <select aria-label="Playback speed" value={p.rate} onChange={e=>p.speed(+e.target.value)}>
            {p.rates.map(n=><option key={n} value={n}>{n}×</option>)}
          </select>
        </label>
        <button className="control loop" title="Toggle loop (L)" aria-pressed={loop.on} onClick={()=>p.updateLoop({...loop,on:!loop.on})}><Repeat2 size={17}/>Loop</button>
        <div className={'times '+(loop.on?'enabled':'')}>{controls[0]}<span>–</span>{controls[1]}</div>
      </div>
      <div className="volume">
        <button className="icon-btn" title={volume?'Mute':'Unmute'} onClick={()=>{
          if (volume) lastVolume.current=volume
          p.setVolume(volume?0:lastVolume.current)
        }}>{volume?<Volume2 size={19}/>:<VolumeX size={19}/>}</button>
        <input aria-label="Volume" type="range" min="0" max="1" step=".01" value={volume} onChange={e=>p.setVolume(+e.target.value)}
          style={{background:'linear-gradient(to right,#cfced5 '+volume*100+'%, #424349 '+volume*100+'%)'}}/>
      </div>
    </div>
    {p.error && <p className="error">{p.error}</p>}
  </section>
}
