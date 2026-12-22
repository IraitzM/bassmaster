import { useEffect, useRef, useState } from 'react'
import { clamp, type Loop, type Session } from './music.ts'
import { youtube, type Player } from './youtube.ts'

const speeds=[0.25,0.5,0.6,0.7,0.75,0.8,0.9,1,1.1,1.25,1.5]
function resume(s: Session) {
  const demo=s.source==='demo'
  const start=demo?13.75:s.start || 0
  const defaults={time:start, rate:demo?0.75:1, loop:demo?{on:true,a:10,b:20}:
    {on:false,a:start,b:Math.min(s.duration,start+8)}}
  try {
    const saved=JSON.parse(localStorage.getItem('practice.'+s.id) || 'null')
    if (saved && saved.time>=0 && saved.time<s.duration && saved.rate>=0.25 && saved.rate<=2 &&
        saved.loop.a>=0 && saved.loop.b<=s.duration && saved.loop.b>saved.loop.a)
      return saved as typeof defaults
  } catch { /* Playback is independent of persistent storage. */ }
  return defaults
}

export function usePlayback(session: Session, audio: Blob | undefined, metadata: (duration:number,title?:string)=>void) {
  const video=FILES_ONLY?undefined:session.videoId
  const [preferences]=useState(()=>resume(session))
  const initial=preferences.time
  const [time,setTime]=useState(initial)
  const [playing,setPlaying]=useState(false)
  const [rate,setRate]=useState(video?1:preferences.rate)
  const [rates,setRates]=useState(video?[1]:speeds)
  const [volume,setVolume]=useState(0.8)
  const [error,setError]=useState('')
  const [ready,setReady]=useState(false)
  const [loop,setLoop]=useState<Loop>(preferences.loop)
  const player=useRef<Player|null>(null)
  const container=useRef<HTMLDivElement>(null)
  const track=useRef<HTMLAudioElement|null>(null)
  const latest=useRef({loop,time,rate,volume,duration:session.duration,metadata})
  latest.current={loop,time,rate,volume,duration:session.duration,metadata}
  useEffect(()=>{
    function remember() {
      const {time,rate,loop}=latest.current
      try {
        localStorage.setItem('practice.'+session.id, JSON.stringify({time,rate,loop}))
      } catch { /* Browser storage can be disabled. */ }
    }
    window.addEventListener('pagehide',remember)
    return ()=>{remember();window.removeEventListener('pagehide',remember)}
  },[session.id])
  const current=()=>track.current?.currentTime ?? player.current?.getCurrentTime() ?? latest.current.time
  const pause=()=>{track.current?.pause(); player.current?.pauseVideo(); setPlaying(false)}
  function jump(value:number) {
    const target=clamp(value,0,latest.current.duration)
    if (track.current) track.current.currentTime=target
    player.current?.seekTo(target,true)
    setTime(target)
  }
  function seek(value:number) {
    if (value<loop.a || value>=loop.b) setLoop({...loop,on:false})
    jump(value)
  }
  function play() {
    if (!ready) return
    if (loop.on && (time<loop.a || time>=loop.b)) jump(loop.a)
    else if (time>=session.duration-0.01) jump(0)
    if (track.current) track.current.play().catch(e=>{
      if (e.name!=='AbortError') setError('Playback failed. Try opening the file again.')
    })
    player.current?.playVideo()
  }
  function toggle() { if (playing) pause(); else play() }
  function speed(value:number) {
    if (player.current) player.current.setPlaybackRate(value)
    else {
      if (track.current) track.current.playbackRate=value
      setRate(value)
    }
  }
  function updateLoop(next: Loop) {
    if (next.b<=next.a) {
      if (next.a!==loop.a) next.b=session.duration
      else next.a=0
    }
    next.a=clamp(next.a,0,session.duration-0.2)
    next.b=clamp(next.b,next.a+0.2,session.duration)
    setLoop(next)
    if (next.on && (time<next.a || time>=next.b)) jump(next.a)
  }
  useEffect(()=>{
    if (track.current) track.current.volume=volume
    player.current?.setVolume(volume*100)
  },[volume])

  useEffect(()=>{
    let closed=false
    const end=()=>{
      if (latest.current.loop.on) {
        jump(latest.current.loop.a)
        void track.current?.play()
        player.current?.playVideo()
      } else {
        setPlaying(false)
        setTime(latest.current.duration)
      }
    }
    if (!video && audio) {
      const url=URL.createObjectURL(audio)
      const media=new Audio(url)
      media.preservesPitch=true
      media.defaultPlaybackRate=latest.current.rate
      media.playbackRate=latest.current.rate
      media.volume=latest.current.volume
      media.onloadedmetadata=()=>{
        media.currentTime=clamp(initial,0,media.duration)
        setReady(true)
      }
      media.onerror=()=>setError('This browser could not play the recording.')
      media.onplay=()=>setPlaying(true)
      media.onpause=()=>setPlaying(false)
      media.onended=end
      track.current=media
      return ()=>{
        media.onplay=media.onpause=media.onloadedmetadata=media.onerror=media.onended=null
        media.pause()
        track.current=null
        URL.revokeObjectURL(url)
      }
    }
    if (FILES_ONLY || !video) return
    let embed: Player | undefined
    let timer: ReturnType<typeof setTimeout>
    const updateVideo=()=>{
      if (!embed || closed) return
      const length=embed.getDuration()
      if (length>0) {
        latest.current.metadata(length,embed.getVideoData()?.title)
        const supported=embed.getAvailablePlaybackRates()
        setRates(supported?.length?supported:[1])
        setLoop(prev=>prev.b<=length?prev:{on:false,a:0,b:Math.min(length,8)})
        if (latest.current.time>length) setTime(0)
      }
    }
    if (!FILES_ONLY) youtube().then(api=>{
      if (closed || !container.current) return
      const mount=document.createElement('div')
      container.current.replaceChildren(mount)
      timer=setTimeout(()=>setError('YouTube did not load. Check your connection or use an authorized audio file.'),18000)
      embed=new api.Player(mount,{
        videoId:video,width:'100%',height:'100%',
        playerVars:{playsinline:1,start:Math.floor(initial),origin:location.origin},
        events:{
          onReady({target}) {
            if (closed) return
            clearTimeout(timer)
            setError('')
            player.current=target
            if (preferences.rate!==1 && target.getAvailablePlaybackRates()?.includes(preferences.rate))
              target.setPlaybackRate(preferences.rate)
            target.setVolume(latest.current.volume*100)
            setReady(true)
            updateVideo()
          },
          onStateChange({data}) {
            if (closed) return
            if (data===0) {end(); return}
            if (data===1 || data===2) {
              setPlaying(data===1)
              updateVideo()
              setTime(current())
            }
          },
          onPlaybackRateChange({data}) {setRate(data)},
          onError({data}) {
            clearTimeout(timer)
            setReady(false)
            setPlaying(false)
            setError('YouTube could not play this embed ('+data+'). Check that embedding is allowed or use an authorized audio file.')
          },
        },
      })
    }).catch(e=>{if (!closed) setError(e.message)})
    return ()=>{closed=true; clearTimeout(timer); embed?.destroy(); player.current=null}
  },[audio,video,initial])

  useEffect(()=>{
    if (!playing) return
    let seekAt=-Infinity
    function tick() {
        const now=performance.now()
        const pos=current(), range=latest.current.loop
        if (range.on && (pos>=range.b || pos<range.a-0.1) && now-seekAt>(video?250:0)) {
          jump(range.a)
          seekAt=now
        } else setTime(pos)
    }
    const timer=setInterval(tick,25)
    return ()=>clearInterval(timer)
  },[playing,video])
  return {container,playing,time,rate,rates,volume,loop,error,ready,setVolume,pause,toggle,seek,speed,updateLoop}
}
export type Playback=ReturnType<typeof usePlayback>
