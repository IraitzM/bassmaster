import { chordInfo, name, type Session } from './music.ts'
import { notate, type Event } from './notation.ts'

const kinds:Record<string,string>={
  '':'major',m:'minor',maj7:'major-seventh',m7:'minor-seventh','7':'dominant',
  m7b5:'half-diminished',dim:'diminished',dim7:'diminished-seventh',aug:'augmented',
  sus2:'suspended-second',sus4:'suspended-fourth','7sus4':'suspended-fourth',
  '6':'major-sixth',m6:'minor-sixth','9':'dominant-ninth',m9:'minor-ninth',
  maj9:'major-ninth','7b9':'dominant','7#9':'dominant','7alt':'dominant','13':'dominant-13th',
}
const lengths:Record<number,string>={1:'16th',2:'eighth',3:'eighth',4:'quarter',6:'quarter',8:'half',12:'half',16:'whole'}
function escape(text:string) {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
function chordXML(symbol:string,offset:number) {
  const {root,quality}=chordInfo(symbol)
  const letter=name(root)
  const alter=letter.includes('♭')?-1:letter.includes('♯')?1:0
  const rootXml=root<0?'<root-step text="">C</root-step>':
    '<root-step>'+letter[0]+'</root-step>'+(alter?'<root-alter>'+alter+'</root-alter>':'')
  const kind=root<0?'<kind text="N.C.">none</kind>':'<kind text="'+quality+'">'+kinds[quality]+'</kind>'
  let degree=''
  if (['7b9','7#9','7sus4'].includes(quality)) {
    const value=quality==='7sus4'?7:9
    const change=quality==='7b9'?-1:quality==='7#9'?1:0
    degree='<degree print-object="no"><degree-value>'+value+'</degree-value><degree-alter>'+change+'</degree-alter><degree-type>add</degree-type></degree>'
  }
  return '<harmony><root>'+rootXml+'</root>'+kind+degree+(offset?'<offset>'+offset+'</offset>':'')+'</harmony>'
}
function eventXML(e:Event) {
  const p=e.pitch
  const note=p?'<pitch><step>'+p.step+'</step>'+(p.alter?'<alter>'+p.alter+'</alter>':'')+'<octave>'+p.octave+'</octave></pitch>':'<rest/>'
  const ties=(tag:string)=>(e.incoming?'<'+tag+' type="stop"/>':'')+(e.outgoing?'<'+tag+' type="start"/>':'')
  const dot=[3,6,12].includes(e.length)?'<dot/>':''
  const accidental=e.accidental===undefined?'':'<accidental>'+['flat','natural','sharp'][e.accidental+1]+'</accidental>'
  return '<note>'+note+'<duration>'+e.length+'</duration>'+ties('tie')+'<type>'+lengths[e.length]+'</type>'+dot+accidental+
    (e.incoming || e.outgoing?'<notations>'+ties('tied')+'</notations>':'')+'</note>'
}

export function musicXML(s:Session) {
  const {bars,fifths,mode}=notate(s)
  if (!bars.length) throw Error('Add notes or chords before exporting the lead sheet.')
  const attributes='<attributes><divisions>4</divisions><key><fifths>'+fifths+'</fifths><mode>'+mode+'</mode></key>'+
    '<time><beats>'+s.beats+'</beats><beat-type>4</beat-type></time><clef><sign>F</sign><line>4</line></clef>'+
    '<transpose><chromatic>0</chromatic><octave-change>-1</octave-change></transpose></attributes>'
  const tempo='<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+s.bpm+
    '</per-minute></metronome></direction-type><sound tempo="'+s.bpm+'"/></direction>'
  const measures=bars.map((bar,i)=>[
    '<measure number="'+bar.number+'"'+(bar.ticks<s.beats*4?' implicit="yes"':'')+'>',
    i===0?attributes+tempo:'',
    ...bar.chords.map(c=>chordXML(c.symbol,c.tick)),
    ...bar.events.map(eventXML),
    i===bars.length-1?'<barline location="right"><bar-style>light-heavy</bar-style></barline>':'',
    '</measure>',
  ].join('\n'))
  return [
    '<?xml version="1.0" encoding="UTF-8"?>','<score-partwise version="4.0">',
    '<work><work-title>'+escape(s.title)+'</work-title></work>',
    '<part-list><score-part id="P1"><part-name>Electric bass</part-name></score-part></part-list>',
    '<part id="P1">',...measures,'</part></score-partwise>',
  ].join('\n')
}
