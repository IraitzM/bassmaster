export interface Player {
  playVideo(): void
  pauseVideo(): void
  getCurrentTime(): number
  getDuration(): number
  seekTo(time: number, allowSeekAhead: boolean): void
  getPlayerState(): number
  getAvailablePlaybackRates(): number[]
  getPlaybackRate(): number
  setPlaybackRate(rate: number): void
  setVolume(volume: number): void
  getVideoData(): { title?: string }
  destroy(): void
}
interface API {
  Player: new (el: HTMLElement, config: {
    width: string; height: string; videoId: string
    playerVars: Record<string, string | number>
    events: {
      onReady(e: {target: Player}): void
      onStateChange(e: {data: number}): void
      onPlaybackRateChange(e: {data: number}): void
      onError(e: {data: number}): void
    }
  }) => Player
}

let api: Promise<API> | undefined
export function youtube() {
  const w=window as Window & {YT?: API; onYouTubeIframeAPIReady?:()=>void}
  if (w.YT?.Player) return Promise.resolve(w.YT)
  if (api) return api
  api=new Promise<API>((resolve,reject)=>{
    const script=document.createElement('script')
    const fail=()=>{
      clearTimeout(timeout)
      api=undefined
      script.remove()
      reject(Error('Could not connect to YouTube. Check your connection or use an authorized audio file.'))
    }
    const timeout=setTimeout(fail,15000)
    script.src='https://www.youtube.com/iframe_api'
    script.onerror=fail
    w.onYouTubeIframeAPIReady=()=>{
      clearTimeout(timeout)
      if (w.YT?.Player) resolve(w.YT)
      else fail()
    }
    document.head.append(script)
  })
  return api
}
