import { memo, type ReactNode } from 'react'
import { signature, type Bar, type Event, type Sheet } from './notation.ts'
import { clamp } from './music.ts'

const ink='#201f1b'
function BassClef() {
  return <g transform="translate(6 0)">
    <path d="M2 32 Q19 24 19 10 C19 -3 5 -2 4 9 A4.2 4.2 0 1 1 2.2 10 C2 -3 24 -5 24 10 Q24 25 2 32"/>
    <circle cx="29" cy="5" r="1.7"/><circle cx="29" cy="15" r="1.7"/>
  </g>
}
function Accidental({v,x,y}:{v:number;x:number;y:number}) {
  return <g transform={'translate('+x+' '+y+')'}>
    {v<0?<path d="M-3 -17H-1.6V-2 C6 -9 8 1 -3 6Z M-1.6 4 Q5 -4 -1.6 -1Z" fillRule="evenodd"/>:
      v>0?<><path d="M-2 -10V12M2 -12V10" stroke={ink} strokeWidth="1.2"/><path d="M-5 -4L5 -7V-4L-5 -1ZM-5 3L5 0V3L-5 6Z"/></>:
        <path d="M-3 -12H-2V-4L3 -6V11H2V3L-3 5Z M-2 -1V2L2 0V-3Z" fillRule="evenodd"/>}
  </g>
}
function Rest({length,x}:{length:number;x:number}) {
  return <g transform={'translate('+x+' 20)'}>
    {length>=8?<rect x="-6" y={length===16?-10:-5} width="12" height="5"/>:
      length>=4?<path d="M-3 -15 L5 -5 L1 1 L6 8 Q-5 2 0 14 Q-10 3 2 5 L-5 -3 L0 -9Z"/>:
      <>{[0,...(length===1?[8]:[])].map(y=><g key={y} transform={'translate('+(-y/3)+' '+y+')'}>
        <circle cx="-2" cy="-4" r="2.6"/><path d="M-3 -3Q2 0 5 -6L0 10" stroke={ink} strokeWidth="1.5" fill="none"/>
      </g>)}</>}
    {[3,6,12].includes(length) && <circle cx="9" cy="-5" r="1.6"/>}
  </g>
}

const yOf=(e:Event)=>40-5*(e.pitch?.line ?? 4)
const flags=(n:number)=>n===1?2:n<4?1:0
function cluster(events:Event[],start:number) {
  const part=[events[start]]
  if (!part[0].note || part[0].length>=4) return part
  for (const e of events.slice(start+1)) {
    if (!e.note || e.length>=4 || Math.floor(e.tick/4)!==Math.floor(part[0].tick/4)) break
    part.push(e)
  }
  return part
}

function Notes({bar,positions,width}:{bar:Bar;positions:number[];width:number}) {
  const elements:ReactNode[]=[]
  for (let i=0;i<bar.events.length;) {
    const group=cluster(bar.events,i)
    const ys=group.map(yOf)
    const up=ys.reduce((a,b)=>a+b)/ys.length>20
    const direction=up?-1:1
    const stemX=(e:Event)=>positions[e.tick]-direction*5.2
    const left=stemX(group[0]),right=stemX(group.at(-1)!)
    const slope=right>left?clamp((ys.at(-1)!-ys[0])*0.4,-5,5)/(right-left):0
    const origins=group.map(e=>yOf(e)-slope*(stemX(e)-left))
    const tip=(x:number)=>(up?Math.min(...origins):Math.max(...origins))+direction*30+slope*(x-left)
    const beam=(x1:number,x2:number,level:number)=>
      <path d={'M'+x1+' '+(tip(x1)-direction*level*7)+' L'+x2+' '+(tip(x2)-direction*level*7)}
        stroke={ink} strokeWidth="4.3" strokeLinecap="butt"/>
    elements.push(<g key={i}>
      {group.length>1 && beam(left-.7,right+.7,0)}
      {group.map((e,j)=>{
        const x=positions[e.tick], y=yOf(e), stem=stemX(e)
        if (!e.pitch) return <Rest key={j} x={x} length={e.length}/>
        const lines:number[]=[]
        for (let l=-10;l>=y;l-=10) lines.push(l)
        for (let l=50;l<=y;l+=10) lines.push(l)
        const next=bar.events[i+j+1]
        const endX=next?positions[next.tick]-6:width-1
        const hasNext=group[j+1]?.length===1
        const hook=group[j-1]?.length!==1
        const tiedY=y-direction*7
        return <g key={j} data-time={e.note?.at}>
          {lines.map(l=><path key={l} d={'M'+(x-9)+' '+l+'h18'} stroke={ink} strokeWidth="1.4"/>)}
          {e.accidental!==undefined && <Accidental x={x-14} y={y} v={e.accidental}/>}
          {e.length<16 && <path d={'M'+stem+' '+y+' V'+tip(stem)} stroke={ink} strokeWidth="1.45"/>}
          {group.length>1 && e.length===1 && (hasNext || hook) &&
            beam(stem,hasNext?stemX(group[j+1]):stem+(j===0?8:-8),1)}
          {group.length===1 && Array.from({length:flags(e.length)},(_,k)=>
            <path key={k} transform={'translate('+stem+' '+(tip(stem)-direction*k*7)+') scale(1 '+(-direction)+')'}
              d="M0 0 C1 9 15 10 7 24 C12 9 1 13 0 7Z"/>)}
          <ellipse cx={x} cy={y} rx={e.length===16?7:6.25} ry="4.55" transform={'rotate(-21 '+x+' '+y+')'}/>
          {e.length>=8 && <ellipse cx={x} cy={y} rx="4.55" ry="2.35" fill="white" transform={'rotate(-34 '+x+' '+y+')'}/>}
          {[3,6,12].includes(e.length) && <circle cx={x+10} cy={y%10?y:y-5} r="1.65"/>}
          {e.outgoing && <path d={'M'+(x+3)+' '+tiedY+' Q'+((x+endX)/2)+' '+(tiedY-direction*9)+' '+endX+' '+tiedY} fill="none" stroke={ink} strokeWidth="1.5"/>}
          {e.incoming && e.tick===0 && <path d={'M1 '+tiedY+'q5 '+(-direction*5)+' '+(x-4)+' 0'} stroke={ink} fill="none" strokeWidth="1.5"/>}
        </g>
      })}
    </g>)
    i+=group.length
  }
  return elements
}

// Give accidentals and brief notes enough room while aligning harmony to the same grid.
function layout(bar:Bar,slashes:boolean) {
  const space=Array<number>(bar.ticks).fill(0)
  const before=Array<number>(bar.ticks).fill(0)
  if (slashes) space.fill(8)
  else for (const e of bar.events) {
    const extra=e.accidental===undefined?0:12
    before[e.tick]=extra
    for(let k=0;k<e.length;k++) space[e.tick+k]=(18+Math.sqrt(e.length)*4)/e.length
  }
  for(const [i,c] of bar.chords.entries()) {
    const until=bar.chords[i+1]?.tick ?? bar.ticks
    const min=(c.symbol.length*12+12)/(until-c.tick)
    for (let k=c.tick;k<until;k++) space[k]=Math.max(space[k],min)
  }
  let x=0
  const offsets=space.map((weight,k)=>{
    x+=before[k]
    const pos=x
    x+=weight
    return pos
  })
  return {bar,offsets,total:x,width:Math.max(164,x+19)}
}
type Layout=ReturnType<typeof layout>

function System({row,width,fifths,first,last,beats,slashes}:{row:Layout[];width:number;fifths:number;first:boolean;last:boolean;beats:number;slashes:boolean}) {
  const prefix=45+Math.abs(fifths)*11+(first?29:0)
  const sum=row.reduce((n,m)=>n+m.width,0)
  const all=slashes?[]:row.flatMap(m=>m.bar.events.map(yOf))
  const top=54-Math.min(0,...all)
  const height=top+Math.max(40,...all)+25
  const keys=(fifths<0?[30,15,35,20,40,25,10]:[10,25,5,20,35,15,30]).slice(0,Math.abs(fifths))
  let left=prefix
  return <svg className="staff-system" viewBox={'0 0 '+width+' '+height} xmlns="http://www.w3.org/2000/svg"
    fill={ink} aria-label={'Bars '+row[0].bar.number+' to '+row.at(-1)!.bar.number}>
    <g transform={'translate(0 '+top+')'}>
      {[0,10,20,30,40].map(y=><path key={y} stroke={ink} strokeWidth=".95" d={'M0 '+y+'H'+width}/>)}
      <path d="M.8 0V40" stroke={ink} strokeWidth="1.6"/>
      <BassClef/>
      {keys.map((y,i)=><Accidental key={i} x={47+i*11} y={y} v={Math.sign(fifths)}/>)}
      {first && <text x={prefix-16} textAnchor="middle" fontFamily="Georgia,serif" fontSize="27" fontWeight="bold">
        <tspan y="19">{beats}</tspan><tspan x={prefix-16} y="39">4</tspan>
      </text>}
      {row.map(({bar,offsets,total,width:weight},idx)=>{
        const w=(width-prefix-4)*weight/sum, x=left
        left+=w
        const positions=offsets.map(v=>15+v*(w-20)/total)
        const final=last && idx===row.length-1
        return <g key={bar.number} className="printed-bar" data-bar={bar.number} data-time={bar.time} transform={'translate('+x+' 0)'}
          role="button" tabIndex={0} aria-label={'Bar '+bar.number+', '+bar.chords.map(c=>c.symbol).join(', ')}>
          <rect className="measure-shade" x="0" y={-top+2} width={w} height={height-6} fill="transparent" rx="4"/>
          <text x="4" y={-top+13} fontSize="10" fontFamily="Arial,sans-serif" fill="#797567">{bar.number}</text>
          {bar.chords.map(c=><text key={c.tick} x={positions[c.tick]-3} y={-top+32}
            fontFamily="Georgia,serif" fontStyle="italic" fontWeight="bold" fontSize="23">
            {c.symbol.replace('m7b5','m7♭5').replace('7b9','7♭9').replace('#','♯')}
          </text>)}
          {slashes ? Array.from({length:Math.ceil(bar.ticks/4)},(_,i)=>
            <path key={i} d="M-10 30L3 10H10L-3 30Z" transform={'translate('+positions[i*4]+' 0)'}/>)
            : <Notes bar={bar} positions={positions} width={w}/>}
          <path d={'M'+(final?w-6:w)+' 0V40'} stroke={ink} strokeWidth="1.4"/>
          {final && <path d={'M'+w+' 0V40'} stroke={ink} strokeWidth="5"/>}
        </g>
      })}
    </g>
  </svg>
}

export const Staff=memo(function Staff({sheet,beats,count,slashes}:{sheet:Sheet;beats:number;count:number;slashes:boolean}) {
  const prefix=74+signature(sheet.fifths).length*11
  const width=prefix+count*250
  const rows:Layout[][]=[]
  let row:Layout[]=[], used=prefix
  for (const bar of sheet.bars) {
    const next=layout(bar,slashes)
    if (row.length && (row.length===count || used+next.width>width)) {
      rows.push(row)
      row=[]
      used=prefix
    }
    row.push(next)
    used+=next.width
  }
  if (row.length) rows.push(row)
  return rows.map((r,i)=><System key={i} row={r} width={width} beats={beats} fifths={sheet.fifths}
    first={i===0} last={i===rows.length-1} slashes={slashes}/>)
})
