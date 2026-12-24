import React,{useCallback,useEffect,useState} from 'react'

const URL='https://pgcveuohlpvygipzbqio.supabase.co'
const KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'

export default function TurnstileCaptcha({onToken}){
 const [challenge,setChallenge]=useState(null)
 const [answer,setAnswer]=useState('')
 const [loading,setLoading]=useState(false)
 const [verifying,setVerifying]=useState(false)
 const [message,setMessage]=useState('')
 const [attempt,setAttempt]=useState(0)
 const notify=useCallback(value=>onToken?.(value),[onToken])
 const issue=useCallback(async()=>{
  setLoading(true);setMessage('');setAnswer('');notify('')
  try{
   const response=await fetch(URL+'/functions/v1/aerifvx-captcha',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'issue'})})
   const data=await response.json().catch(()=>({}))
   if(!response.ok||!data.challenge_id||!data.image)throw new Error(data.error||'验证码暂时无法加载，请重试。')
   setChallenge(data)
  }catch(error){setChallenge(null);setMessage(error.message||'验证码服务暂时不可用。')}
  finally{setLoading(false)}
 },[notify])
 useEffect(()=>{issue();return()=>notify('')},[issue,attempt,notify])
 async function verify(){
  if(!challenge?.challenge_id||!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/i.test(answer.trim())){setMessage('请输入图片中的6位字符。');return}
  setVerifying(true);setMessage('')
  try{
   const response=await fetch(URL+'/functions/v1/aerifvx-captcha',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'verify',challenge_id:challenge.challenge_id,answer:answer.trim().toUpperCase()})})
   const data=await response.json().catch(()=>({}))
   if(!response.ok||!data.proof)throw new Error(data.error||'验证失败，请重新识别。')
   notify(data.proof);setMessage('人机验证已通过');setChallenge(null);setAnswer('')
  }catch(error){notify('');setMessage(error.message||'验证失败，请重新获取。');setChallenge(null);setAttempt(v=>v+1)}
  finally{setVerifying(false)}
 }
 return <div className="merchant-turnstile-wrap" aria-live="polite">
  <div className="merchant-turnstile" style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',minHeight:76}}>
   {challenge?.image&&<img src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(challenge.image)} alt="AeRifvX 人机验证码" width="220" height="72" style={{display:'block',maxWidth:'100%',borderRadius:12}}/>}
   <button type="button" onClick={()=>setAttempt(v=>v+1)} disabled={loading||verifying} aria-label="刷新验证码" style={{padding:'9px 12px',borderRadius:10}}>换一张</button>
  </div>
  <div style={{display:'flex',gap:8,marginTop:9,alignItems:'center'}}>
   <input value={answer} onChange={e=>setAnswer(e.target.value.toUpperCase().replace(/[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g,'').slice(0,6))} maxLength={6} inputMode="text" autoComplete="off" aria-label="输入图形验证码" placeholder="输入图片中的6位字符" disabled={!challenge||loading||verifying} style={{minWidth:0,flex:1}}/>
   <button type="button" onClick={verify} disabled={!challenge||answer.length!==6||loading||verifying} style={{padding:'10px 14px',borderRadius:10,whiteSpace:'nowrap'}}>{verifying?'验证中…':'验证'}</button>
  </div>
  {(loading||verifying)&&<p className="merchant-turnstile-status">{loading?'正在获取安全验证…':'正在验证…'}</p>}
  {message&&<p className={'merchant-turnstile-status '+(message.includes('通过')?'is-verified':'')}>{message}</p>}
 </div>
}
