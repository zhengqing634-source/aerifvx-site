import React,{useEffect,useRef,useState} from 'react'

const SCRIPT_ID='aerifvx-cloudflare-turnstile'

export default function TurnstileCaptcha({siteKey,onToken}){
 const hostRef=useRef(null)
 const widgetRef=useRef(null)
 const callbackRef=useRef(onToken)
 const [status,setStatus]=useState('loading')
 const [attempt,setAttempt]=useState(0)
 callbackRef.current=onToken

 useEffect(()=>{
  let cancelled=false
  let poll=null
  let script=null
  let rendered=false
  const fail=()=>{if(!cancelled){setStatus('error');callbackRef.current?.('')}}
  const render=()=>{
   if(cancelled||rendered||!hostRef.current||!window.turnstile)return
   try{
    widgetRef.current=window.turnstile.render(hostRef.current,{
     sitekey:siteKey,
     theme:'auto',
     size:'normal',
     appearance:'always',
     callback:(token)=>{if(!cancelled){setStatus('verified');callbackRef.current?.(token)}},
     'expired-callback':()=>{if(!cancelled){setStatus('expired');callbackRef.current?.('')}},
     'error-callback':()=>{if(!cancelled){setStatus('error');callbackRef.current?.('')}}
    })
    rendered=true
    setStatus('ready')
   }catch(error){fail()}
  }
  const start=()=>{
   if(window.turnstile){render();return}
   script=document.getElementById(SCRIPT_ID)
   if(!script){
    script=document.createElement('script')
    script.id=SCRIPT_ID
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async=true
    script.defer=true
    document.head.appendChild(script)
   }
   script.addEventListener('load',render)
   script.addEventListener('error',fail)
   // Handle a script tag inserted by another component or a previous render.
   poll=window.setInterval(()=>{
    if(window.turnstile){window.clearInterval(poll);render()}
   },150)
   window.setTimeout(()=>{if(!cancelled&&!window.turnstile)fail()},12000)
  }
  setStatus('loading')
  start()
  return()=>{
   cancelled=true
   if(poll)window.clearInterval(poll)
   if(script){script.removeEventListener('load',render);script.removeEventListener('error',fail)}
   if(widgetRef.current&&window.turnstile){try{window.turnstile.remove(widgetRef.current)}catch{}}
   widgetRef.current=null
  }
 },[siteKey,attempt])

 return <div className="merchant-turnstile-wrap" aria-live="polite">
  <div className="merchant-turnstile" ref={hostRef} aria-label="Cloudflare 人机验证"/>
  {status==='loading'&&<p className="merchant-turnstile-status">正在加载人机验证…</p>}
  {status==='error'&&<div className="merchant-turnstile-error"><span>人机验证暂时无法加载，请检查网络后重试。</span><button type="button" onClick={()=>setAttempt(v=>v+1)}>重新加载验证</button></div>}
  {status==='expired'&&<p className="merchant-turnstile-status">验证已过期，请重新完成验证。</p>}
  {status==='verified'&&<p className="merchant-turnstile-status is-verified">人机验证已通过</p>}
 </div>
}
