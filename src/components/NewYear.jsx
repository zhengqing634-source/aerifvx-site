import React, { useState } from 'react'
import useAnnouncements from '../hooks/useAnnouncements'
import './newYear.css'

const wishes = ['愿你新岁安康，常有好消息。', '愿你想见的人，恰好也在来见你的路上。', '愿你的小店常有新客，也常有老友。', '愿你今年的第一个心愿，早早实现。']
const rays = Array.from({ length: 24 }, (_, i) => (
  <g key={i} transform={'rotate(' + (i*15) + ')'}>
    <path d={i%2 ? 'M0 -18 Q1 -32 0 -48' : 'M0 -23 Q2 -42 0 -64'} strokeWidth={i%2 ? 1.3 : 1.8} stroke="currentColor" fill="none" strokeLinecap="round" />
    <circle cy={i%2 ? -56 : -72} r={i%3 ? 1.8 : 2.8} fill="currentColor" />
  </g>
))

export function NewYearCard({notice, compact=false}) {
  const [shot, setShot] = useState(0)
  const [expanded, setExpanded] = useState(false)
  return <section className={'arx-newyear' + (compact ? ' is-compact' : '')} aria-label="新年贺词">
    <div className="arx-festival-art" aria-hidden="true" key={shot}>
      {[0,1,2].map(i => <svg key={i} viewBox="-80 -80 160 160">{rays}</svg>)}
    </div>
    <svg className="arx-hills" viewBox="0 0 850 96" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({length:12},(_,i)=><path key={i} d={'M-20 '+(68+i*3)+' Q124 '+(24+i*8)+' 338 76 T650 '+(46+i*5)+' Q782 '+(8+i*4)+' 880 46'} />)}
    </svg>
    <div className="arx-greeting">
      <span>AeRifvX <i/> 元旦贺词</span>
      <h2>{notice.title}</h2>
      <p aria-live="polite">{shot ? wishes[(shot-1)%wishes.length] : notice.summary}</p>
      {expanded && <div className="arx-letter">{notice.body.map(line=><p key={line}>{line}</p>)}</div>}
      <div className="arx-wish-actions">
        <button type="button" onClick={()=>setShot(s=>s+1)}>点亮烟花</button>
        <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'收起贺词':'展开贺词'}</button>
      </div>
    </div>
  </section>
}

export default function StoreGreeting(){
  const [notice] = useAnnouncements()
  return notice?.year ? <NewYearCard key={notice.id} notice={notice}/> : null
}