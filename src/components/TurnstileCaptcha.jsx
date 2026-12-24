import React,{useEffect,useRef} from 'react'

const SCRIPT_ID='aerifvx-cloudflare-turnstile'

export default function TurnstileCaptcha({siteKey,onToken}){
 const hostRef=useRef(null)
 const widgetRef=useRef(null)
 const callbackRef=useRef(onToken)
 callbackRef.current=onToken

 useEffect(()=>{
  let cancelled=false
  const render=()=>{
   if(cancelled||!hostRef.current||!window.turnstile||widgetRef.current)return
   widgetRef.current=window.turnstile.render(hostRef.current,{
    sitekey:siteKey,
    callback:(token)=>callbackRef.current?.(token),
    'expired-callback':()=>callbackRef.current?.(''),
    'error-callback':()=>callbackRef.current?.('')
   })
  }
  let script=document.getElementById(SCRIPT_ID)
  if(window.turnstile){render()}
  else if(!script){
   script=document.createElement('script')
   script.id=SCRIPT_ID
   script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
   script.async=true
   script.defer=true
   script.onload=render
   document.head.appendChild(script)
  }else{
   script.addEventListener('load',render)
  }
  return()=>{
   cancelled=true
   if(script)script.removeEventListener('load',render)
   if(widgetRef.current&&window.turnstile){
    try{window.turnstile.remove(widgetRef.current)}catch{}
   }
   widgetRef.current=null
  }
 },[siteKey])

 return <div className="merchant-turnstile" ref={hostRef} aria-label="人机验证"/>
}
