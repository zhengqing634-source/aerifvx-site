import { connectivity, isDisconnected } from '../services/reachability'
import React,{useCallback,useEffect,useRef,useState} from 'react'

const URL='https://pgcveuohlpvygipzbqio.supabase.co'
const KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const TURNSTILE_SITE_KEY='0x4AAAAAAG_m5c6VyGK-VzWb'
const SCRIPT='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const TURNSTILE_TIMEOUT_MS=12000
const REQUEST_TIMEOUT_MS=8000
const PROOF_TTL_MS=120000
const PROOF_REFRESH_BEFORE_EXPIRY_MS=5000

async function fetchWithTimeout(url,options={},timeout=REQUEST_TIMEOUT_MS){
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),timeout)
 try{return await fetch(url,{...options,signal:controller.signal})}
 finally{clearTimeout(timer)}
}

// Only offer known public routes. Never copy query strings, form input or credentials.
function AlternateEntry(){
 const route=window.location.hash.split('?')[0]
 if(!['#/game-store-admin','#/merchant-admin','#/game-store-merchant','#/buyer-account','#/buyer-password-recovery'].includes(route))return null
 const base=location.hostname==='aerifvx-site.pages.dev'
  ?'https://zhengqing634-source.github.io/aerifvx-site/'
  :'https://aerifvx-site.pages.dev/'
 return <div className="merchant-turnstile-error">
  <a className="captcha-mode-switch" href={base+route} referrerPolicy="no-referrer" rel="noreferrer">打开备用站点继续验证</a>
  <span className="merchant-turnstile-status">需重新填写账号信息，登录状态不会跨站传递。</span>
 </div>
}

export default function TurnstileCaptcha({onToken,fallbackSupported=false}){
 const [mode,setMode]=useState('turnstile')
 const [challenge,setChallenge]=useState(null)
 const [answer,setAnswer]=useState('')
 const [loading,setLoading]=useState(false)
 const [verifying,setVerifying]=useState(false)
 const [message,setMessage]=useState('')
 const [attempt,setAttempt]=useState(0)
 const [showAlternate,setShowAlternate]=useState(false)
 const [turnstileReady,setTurnstileReady]=useState(false)
 const mountRef=useRef(null)
 const widgetRef=useRef(null)
 const exchangeInFlightRef=useRef(false)
 const lastTurnstileTokenRef=useRef('')
 const proofTimerRef=useRef(null)
 const notify=useCallback(value=>onToken?.(value),[onToken])

 const clearProof=useCallback((clearMessage=false)=>{
  if(proofTimerRef.current!==null){clearTimeout(proofTimerRef.current);proofTimerRef.current=null}
  notify('')
  if(clearMessage)setMessage('')
 },[notify])

 const publishProof=useCallback((credential,successMessage,prefix='proof:',ttl=PROOF_TTL_MS)=>{
  if(proofTimerRef.current!==null)clearTimeout(proofTimerRef.current)
  notify(prefix+credential)
  setMessage(successMessage)
  proofTimerRef.current=setTimeout(()=>{
   proofTimerRef.current=null
   notify('')
   setMessage('验证凭证已过期，请重新完成人机验证。')
   if(mode==='turnstile'&&widgetRef.current!==null){
    setAttempt(v=>v+1)
    lastTurnstileTokenRef.current=''
   }else if(mode==='fallback'){
    setChallenge(null);setAnswer('');setAttempt(v=>v+1)
   }
  },ttl-PROOF_REFRESH_BEFORE_EXPIRY_MS)
 },[mode,notify])

 const exchangeTurnstile=useCallback(async token=>{
  if(!token||exchangeInFlightRef.current||lastTurnstileTokenRef.current===token)return
  exchangeInFlightRef.current=true
  lastTurnstileTokenRef.current=token
  setVerifying(true);setMessage('正在确认原有人机验证…');clearProof()
  try{
   // Supabase Auth also validates Turnstile tokens. Do not redeem the same
   // single-use token here first; pass it through for Auth's own Siteverify.
   publishProof(token,'原有人机验证已通过','turnstile:',300000)
  }catch(error){
   clearProof()
   setMessage(error instanceof Error?error.message:'原有人机验证暂不可用，请重试。')
   if(fallbackSupported)setMode('fallback')
  }finally{exchangeInFlightRef.current=false;setVerifying(false)}
 },[clearProof,publishProof,fallbackSupported])

 const retryCount=useRef(0)
 useEffect(()=>{
  if(mode!=='turnstile')return
  let disposed=false,failed=false,waitingForNetwork=false,timeoutId=null,retryId=null,script=null
  const stopTimer=()=>{clearTimeout(timeoutId);timeoutId=null}
  const retry=()=>{
   if(disposed)return
   disposed=true
   setAttempt(v=>v+1)
  }
  const fail=(reason,transient=true)=>{
   if(disposed||failed)return
   failed=true
   stopTimer()
   clearProof()
   lastTurnstileTokenRef.current=''
   setTurnstileReady(false)
   waitingForNetwork=transient
   if(transient&&isDisconnected()){
    setMessage('网络已断开，恢复连接后将自动重新加载验证。')
    return
   }
   if(transient&&retryCount.current<2){
    const delay=[1500,4000][retryCount.current++]
    setMessage(reason+' 正在自动重连（'+retryCount.current+'/2）…')
    retryId=setTimeout(retry,delay)
    return
   }
   if(!fallbackSupported){
    setShowAlternate(true)
    setMessage(reason+(transient?' 请检查网络能否访问 challenges.cloudflare.com，或换用系统浏览器重试。':'')+' 此操作需要原有安全验证，备用图形验证码不能替代。')
    return
   }
   setMode('fallback')
  }
  const offline=()=>{
   if(disposed)return
   clearTimeout(retryId)
   if(!failed)fail('网络已断开。')
  }
  const online=()=>{
   if(waitingForNetwork&&!disposed&&!isDisconnected()){retryCount.current=0;retry()}
  }
  const error=raw=>{
   const code=String(raw||'')
   const suffix=/^\d{6}$/.test(code)?'（'+code+'）':''
   if(code==='110200')fail('当前域名 '+location.hostname+' 未获 Cloudflare 验证授权'+suffix+'，请联系管理员。',false)
   else if(['110100','110110','400020','400021','400070'].includes(code))fail('Cloudflare 验证站点配置异常'+suffix+'，请联系管理员。',false)
   else if(code==='200100')fail('请检查设备时间和浏览器缓存'+suffix+'。',false)
   else if(code==='200500')fail('无法连接 Cloudflare 验证框'+suffix+'。')
   else if(['110600','110620'].includes(code))fail('验证超时'+suffix+'，请重新验证。')
   else fail('Cloudflare 验证未完成'+suffix+'，请重新验证。',!code)
   return true
  }
  const mount=()=>{
   if(disposed||failed||!mountRef.current)return
   stopTimer()
   if(!window.turnstile?.render){scriptError();return}
   if(script)script.dataset.aerifvxLoadState='loaded'
   // Script readiness does not guarantee that its cross-origin frame has connected.
   // Stop timing when Cloudflare asks for input, so slow users aren't interrupted.
   timeoutId=setTimeout(()=>fail('Cloudflare 验证框连接超时。'),20000)
   try{
    const id=window.turnstile.render(mountRef.current,{
     sitekey:TURNSTILE_SITE_KEY,theme:'auto',action:'aerifvx_auth',
     retry:'never','refresh-expired':'manual','refresh-timeout':'manual',
     'before-interactive-callback':stopTimer,
     callback:token=>{
      if(disposed||failed||!token)return
      stopTimer()
      retryCount.current=0
      exchangeTurnstile(token)
     },
     'expired-callback':()=>fail('验证已过期。'),
     'timeout-callback':()=>fail('验证等待超时。'),
     'error-callback':error
    })
    if(id===undefined||id===null)throw new Error('No widget id')
    widgetRef.current=id
    if(!failed)setTurnstileReady(true)
   }catch{fail('Cloudflare 验证初始化失败。')}
  }
  const scriptError=()=>{
   if(disposed||failed)return
   if(script)script.dataset.aerifvxLoadState='error'
   fail('无法加载 Cloudflare 验证脚本。')
  }
  clearProof(true)
  setShowAlternate(false)
  setTurnstileReady(false)
  connectivity.addEventListener('lost',offline)
  connectivity.addEventListener('restored',online)
  window.addEventListener('online',online)
  if(isDisconnected())offline()
  else if(window.turnstile?.render)mount()
  else{
   script=document.querySelector('script[data-aerifvx-turnstile]')
   if(script?.dataset.aerifvxLoadState==='error'){script.remove();script=null}
   if(!script){
    script=document.createElement('script')
    script.src=SCRIPT;script.async=true;script.defer=true
    script.dataset.aerifvxTurnstile='true';script.dataset.aerifvxLoadState='loading'
   }
   script.addEventListener('load',mount)
   script.addEventListener('error',scriptError)
   timeoutId=setTimeout(scriptError,TURNSTILE_TIMEOUT_MS)
   if(!script.isConnected)document.head.appendChild(script)
  }
  return()=>{
   disposed=true
   stopTimer()
   clearTimeout(retryId)
   connectivity.removeEventListener('lost',offline)
   connectivity.removeEventListener('restored',online)
   window.removeEventListener('online',online)
   script?.removeEventListener('load',mount)
   script?.removeEventListener('error',scriptError)
   if(widgetRef.current!==null){
    try{window.turnstile?.remove(widgetRef.current)}catch{}
    widgetRef.current=null
   }
  }
 },[mode,attempt,exchangeTurnstile,clearProof,fallbackSupported])

 const issue=useCallback(async()=>{
  setLoading(true);setAnswer('');clearProof()
  try{
   const response=await fetchWithTimeout(URL+'/functions/v1/aerifvx-captcha',{
    method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},
    body:JSON.stringify({action:'issue'})
   })
   const data=await response.json().catch(()=>({}))
   if(!response.ok||!data.challenge_id||!data.image)throw new Error(data.error||'备用验证码暂时无法加载，请重试。')
   setChallenge(data);setMessage('')
  }catch(error){
   setChallenge(null)
   setMessage(error.name==='AbortError'?'备用验证码请求超时，请检查网络后重试。':(error.message||'备用验证码服务暂时不可用。'))
  }finally{setLoading(false)}
 },[clearProof])
 useEffect(()=>{if(mode!=='fallback')return;issue();return()=>clearProof()},[mode,issue,attempt,clearProof])

 async function verify(){
  if(!challenge?.challenge_id||!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/i.test(answer.trim())){setMessage('请输入图片中的6位字符。');return}
  setVerifying(true);setMessage('');clearProof()
  try{
   const response=await fetchWithTimeout(URL+'/functions/v1/aerifvx-captcha',{
    method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},
    body:JSON.stringify({action:'verify',challenge_id:challenge.challenge_id,answer:answer.trim().toUpperCase()})
   })
   const data=await response.json().catch(()=>({}))
   if(!response.ok||!data.proof)throw new Error(data.error||'验证失败，请重新识别。')
   publishProof(data.proof,'备用人机验证已通过','proof:',PROOF_TTL_MS)
   setChallenge(null);setAnswer('')
  }catch(error){
   clearProof()
   setMessage(error.name==='AbortError'?'验证请求超时，请重新获取验证码。':(error.message||'验证失败，请重新获取。'))
   setChallenge(null);setAttempt(v=>v+1)
  }finally{setVerifying(false)}
 }
 useEffect(()=>{
  if(fallbackSupported||mode!=='fallback')return
  clearProof(true);setChallenge(null);setAnswer('');setMode('turnstile');setAttempt(v=>v+1)
 },[fallbackSupported,mode,clearProof])

 function retryTurnstile(){
  retryCount.current=0
  lastTurnstileTokenRef.current=''
  clearProof(true)
  const failedScript=document.querySelector('script[data-aerifvx-turnstile]')
  if(failedScript?.dataset.aerifvxLoadState==='error')failedScript.remove()
  setTurnstileReady(false);setAttempt(v=>v+1)
 }
 function switchMode(next){
  retryCount.current=0
  if(!fallbackSupported&&next==='fallback')return
  clearProof(true);setChallenge(null);setAnswer('');setTurnstileReady(false)
  lastTurnstileTokenRef.current=''
  setMode(next);setAttempt(v=>v+1)
 }
 useEffect(()=>()=>{if(proofTimerRef.current!==null)clearTimeout(proofTimerRef.current)},[])
 return <div className="merchant-turnstile-wrap" aria-live="polite">
  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap',marginBottom:8}}>
   <strong style={{fontSize:13}}>{mode==='turnstile'?'首选安全验证':'备用安全验证'}</strong>
   {fallbackSupported?<button type="button" className="captcha-mode-switch" aria-pressed={mode==='fallback'} onClick={()=>switchMode(mode==='turnstile'?'fallback':'turnstile')} disabled={verifying||loading}>{mode==='turnstile'?'切换到备用验证方式':'切换回原有验证方式'}</button>:<span className="merchant-turnstile-status">此操作需要原有安全验证</span>}
  </div>
  {mode==='turnstile'?<div ref={mountRef} style={{minHeight:66,display:'flex',alignItems:'center'}}/>:<>
   <div className="merchant-turnstile" style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',minHeight:76}}>
    {challenge?.image&&<img src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(challenge.image)} alt="AeRifvX 备用人机验证码" width="220" height="72" style={{display:'block',maxWidth:'100%',borderRadius:12}}/>}
    <button type="button" onClick={()=>setAttempt(v=>v+1)} disabled={loading||verifying} aria-label="刷新验证码" style={{padding:'9px 12px',borderRadius:10}}>换一张</button>
   </div>
   <div style={{display:'flex',gap:8,marginTop:9,alignItems:'center'}}>
    <input value={answer} onChange={e=>setAnswer(e.target.value.toUpperCase().replace(/[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g,'').slice(0,6))} maxLength={6} inputMode="text" autoComplete="off" aria-label="输入图形验证码" placeholder="输入图片中的6位字符" disabled={!challenge||loading||verifying} style={{minWidth:0,flex:1}}/>
    <button type="button" onClick={verify} disabled={!challenge||answer.length!==6||loading||verifying} style={{padding:"10px 14px",borderRadius:10,whiteSpace:"nowrap"}}>{verifying?'验证中…':'验证'}</button>
   </div>
  </>}
  {(loading||verifying)&&<p className="merchant-turnstile-status">{loading?'正在获取安全验证…':'正在验证…'}</p>}
  {message&&<p className={'merchant-turnstile-status '+(message.endsWith('已通过')?'is-verified':'')}>{message}</p>}
  {mode==='turnstile'&&showAlternate&&!fallbackSupported&&<AlternateEntry/>}
  {mode==='turnstile'&&!turnstileReady&&message&&!fallbackSupported&&<button type="button" className="captcha-mode-switch" onClick={retryTurnstile} disabled={verifying||loading}>重新加载原有人机验证</button>}
  {!turnstileReady&&mode==='turnstile'&&!message&&<p className="merchant-turnstile-status">正在加载原有人机验证…{fallbackSupported?'如果当前网络无法访问验证服务，系统将自动切换备用验证。':'此操作必须由 Supabase Auth 原有验证完成，备用验证码不适用于此操作。'}</p>}
 </div>
}
