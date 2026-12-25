import React,{useCallback,useEffect,useRef,useState} from 'react'

const URL='https://pgcveuohlpvygipzbqio.supabase.co'
const KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const TURNSTILE_SITE_KEY='0x4AAAAAAG_m5c6VyGK-VzWb'
const SCRIPT='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const REQUEST_TIMEOUT=12000

async function requestWithTimeout(url,options={}){
 const controller=new AbortController()
 const timer=window.setTimeout(()=>controller.abort(),REQUEST_TIMEOUT)
 try{return await fetch(url,{...options,signal:controller.signal})}
 catch(error){if(error?.name==='AbortError')throw new Error('安全验证请求超时，请检查网络或切换备用验证方式。');throw error}
 finally{window.clearTimeout(timer)}
}

export default function TurnstileCaptcha({onToken}){
 const [mode,setMode]=useState('turnstile')
 const [challenge,setChallenge]=useState(null)
 const [answer,setAnswer]=useState('')
 const [loading,setLoading]=useState(false)
 const [verifying,setVerifying]=useState(false)
 const [message,setMessage]=useState('')
 const [attempt,setAttempt]=useState(0)
 const [turnstileReady,setTurnstileReady]=useState(false)
 const mountRef=useRef(null)
 const widgetRef=useRef(null)
 const fallbackTriggeredRef=useRef(false)
 const notify=useCallback(value=>onToken?.(value),[onToken])

 const switchMode=useCallback(next=>{
  fallbackTriggeredRef.current=next==='fallback'
  notify('');setMessage('');setChallenge(null);setAnswer('')
  setMode(next);setAttempt(v=>v+1)
 },[notify])

 const useFallback=useCallback(reason=>{
  if(fallbackTriggeredRef.current)return
  fallbackTriggeredRef.current=true
  notify('');setMessage(reason||'原有人机验证暂不可用，已自动切换备用验证。')
  setMode('fallback');setAttempt(v=>v+1)
 },[notify])

 const exchangeTurnstile=useCallback(async token=>{
  setVerifying(true);setMessage('正在确认原有人机验证…');notify('')
  try{
   const response=await requestWithTimeout(URL+'/functions/v1/aerifvx-captcha',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'verify_turnstile',token})})
   const data=await response.json().catch(()=>({}))
   if(!response.ok||!data.proof)throw new Error(data.error||'原有人机验证暂不可用。')
   notify(data.proof);setMessage('原有人机验证已通过')
  }catch(error){useFallback(error.message||'原有人机验证失败，已自动切换备用验证。')}
  finally{setVerifying(false)}
 },[notify,useFallback])

 useEffect(()=>{
  if(mode!=='turnstile')return
  let cancelled=false
  const timeoutId=window.setTimeout(()=>useFallback('Cloudflare 验证组件加载超时，已自动切换备用验证。'),9000)
  const mount=()=>{
   if(cancelled||!window.turnstile||!mountRef.current)return
   try{
    if(widgetRef.current!==null){window.turnstile.remove(widgetRef.current);widgetRef.current=null}
    widgetRef.current=window.turnstile.render(mountRef.current,{
     sitekey:TURNSTILE_SITE_KEY,
     theme:'auto',
     callback:token=>exchangeTurnstile(token),
     'expired-callback':()=>{notify('');setMessage('验证已过期，请重新完成验证。')},
     'error-callback':()=>{useFallback('Cloudflare 验证连接失败（可能是当前网络无法访问验证节点），已自动切换备用验证。');return true}
    })
    setTurnstileReady(true)
    window.clearTimeout(timeoutId)
   }catch{useFallback('原有人机验证暂时无法初始化，已自动切换备用验证。')}
  }
  if(window.turnstile){mount()}
  else{
   let script=document.querySelector('script[data-aerifvx-turnstile]')
   if(!script){script=document.createElement('script');script.src=SCRIPT;script.async=true;script.defer=true;script.dataset.aerifvxTurnstile='true';document.head.appendChild(script)}
   script.addEventListener('load',mount)
   script.addEventListener('error',()=>useFallback('Cloudflare 验证脚本无法连接，已自动切换备用验证。'),{once:true})
  }
  return()=>{
   cancelled=true;window.clearTimeout(timeoutId)
   const script=document.querySelector('script[data-aerifvx-turnstile]')
   script?.removeEventListener('load',mount)
   if(widgetRef.current!==null){window.turnstile?.remove(widgetRef.current);widgetRef.current=null}
  }
 },[mode,attempt,exchangeTurnstile,notify,useFallback])

 const issue=useCallback(async()=>{
  setLoading(true);setMessage('');setAnswer('');notify('')
  try{
   const response=await requestWithTimeout(URL+'/functions/v1/aerifvx-captcha',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'issue'})})
   const data=await response.json().catch(()=>({}))
   if(!response.ok||!data.challenge_id||!data.image)throw new Error(data.error||'备用验证码暂时无法加载，请重试。')
   setChallenge(data)
  }catch(error){setChallenge(null);setMessage(error.message||'备用验证码服务暂时不可用。')}
  finally{setLoading(false)}
 },[notify])
 useEffect(()=>{if(mode!=='fallback')return;issue();return()=>notify('')},[mode,issue,attempt,notify])

 async function verify(){
  if(!challenge?.challenge_id||!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/i.test(answer.trim())){setMessage('请输入图片中的6位字符。');return}
  setVerifying(true);setMessage('')
  try{
   const response=await requestWithTimeout(URL+'/functions/v1/aerifvx-captcha',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'verify',challenge_id:challenge.challenge_id,answer:answer.trim().toUpperCase()})})
   const data=await response.json().catch(()=>({}))
   if(!response.ok||!data.proof)throw new Error(data.error||'验证失败，请重新识别。')
   notify(data.proof);setMessage('备用人机验证已通过');setChallenge(null);setAnswer('')
  }catch(error){notify('');setMessage(error.message||'验证失败，请重新获取。');setChallenge(null);setAttempt(v=>v+1)}
  finally{setVerifying(false)}
 }
 return <div className="merchant-turnstile-wrap" aria-live="polite">
  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',marginBottom:8}}>
   <strong style={{fontSize:13}}>{mode==='turnstile'?'首选安全验证':'备用安全验证'}</strong>
   <button type="button" className="captcha-mode-switch" aria-pressed={mode==='fallback'} onClick={()=>switchMode(mode==='turnstile'?'fallback':'turnstile')} disabled={verifying||loading}>{mode==='turnstile'?'切换到备用验证方式':'切换回原有验证方式'}</button>
  </div>
  {mode==='turnstile'?<div ref={mountRef} style={{minHeight:66,display:'flex',alignItems:'center'}}/>:<>
   <div className="merchant-turnstile" style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',minHeight:76}}>
    {challenge?.image&&<img src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(challenge.image)} alt="AeRifvX 备用人机验证码" width="220" height="72" style={{display:'block',maxWidth:'100%',borderRadius:12}}/>}
    <button type="button" onClick={()=>setAttempt(v=>v+1)} disabled={loading||verifying} aria-label="刷新验证码" style={{padding:'9px 12px',borderRadius:10}}>换一张</button>
   </div>
   <div style={{display:'flex',gap:8,marginTop:9,alignItems:'center'}}>
    <input value={answer} onChange={e=>setAnswer(e.target.value.toUpperCase().replace(/[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g,'').slice(0,6))} maxLength={6} inputMode="text" autoComplete="off" aria-label="输入图形验证码" placeholder="输入图片中的6位字符" disabled={!challenge||loading||verifying} style={{minWidth:0,flex:1}}/>
    <button type="button" onClick={verify} disabled={!challenge||answer.length!==6||loading||verifying} style={{padding:'10px 14px',borderRadius:10,whiteSpace:'nowrap'}}>{verifying?'验证中…':'验证'}</button>
   </div>
  </>}
  {(loading||verifying)&&<p className="merchant-turnstile-status">{loading?'正在获取安全验证…':'正在验证…'}</p>}
  {message&&<p className={'merchant-turnstile-status '+(message.includes('通过')?'is-verified':'')}>{message}</p>}
  {!turnstileReady&&mode==='turnstile'&&!message&&<p className="merchant-turnstile-status">正在加载安全验证…若加载超时，将自动切换备用验证。</p>}
 </div>
}
