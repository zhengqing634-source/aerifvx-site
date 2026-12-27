import React,{useState} from 'react'
import TurnstileCaptcha from '../components/TurnstileCaptcha'
import LoadingIndicator from '../components/LoadingIndicator'
import StoreThemeToggle from '../components/StoreThemeToggle'
import '../styles/store.css'

const URL='https://pgcveuohlpvygipzbqio.supabase.co'
const KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'

function getAccountReturnTarget(){try{const target=localStorage.getItem('aerifvx_buyer_return_to')||'';if(target==='#/game-store'||/^#\/merchant\/[A-Za-z0-9_%.-]+$/.test(target))return target}catch{}return '#/game-store'}
export default function BuyerPasswordRecovery(){
 const returnTarget=getAccountReturnTarget()
 const [identity,setIdentity]=useState('')
 const [code,setCode]=useState('')
 const [password,setPassword]=useState('')
 const [confirm,setConfirm]=useState('')
 const [captcha,setCaptcha]=useState('')
 const [captchaAttempt,setCaptchaAttempt]=useState(0)
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const [done,setDone]=useState(false)
 async function submit(){
  if(password.length<8||password.length>128){setNotice('新密码必须为8–128位，恰好8位也可以。');return}
  if(!captcha){setNotice('请先完成人机验证。');return}
  if(password!==confirm){setNotice('两次输入的新密码不一致。');return}
  setBusy(true);setNotice('')
  try{
   const response=await fetch(URL+'/functions/v1/buyer-auth',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'reset_password',identity:identity.trim(),recovery_code:code.trim().toUpperCase(),new_password:password,captcha_proof:captcha})})
   const data=await response.json().catch(()=>({}))
   if(!response.ok)throw new Error(data.error||'密码重置失败，请检查账号和恢复码。')
   setDone(true);setNotice(data.message||'密码已重置。现在可以返回登录页面，使用新密码登录。')
  }catch(error){setNotice(error.message||'密码重置失败，请稍后重试。')}
  finally{setBusy(false);setCaptcha('');setCaptchaAttempt(v=>v+1)}
 }
 return <main className="store-v2 store-ambient-page buyer-account-page"><div className="store-v2-topbar"><a className="store-v2-brand" href={returnTarget}><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>ACCOUNT RECOVERY / SECURE RESET</small></span></a><StoreThemeToggle/></div><div className="buyer-account-wrap"><header className="buyer-account-heading"><span className="store-v2-kicker">AERIFVX / PASSWORD RECOVERY</span><h1>忘记密码</h1><p>这是独立的账号恢复功能，不需要先登录。使用你此前在用户中心生成并保存的未使用恢复码验证身份。</p></header><section className="buyer-account-card buyer-recovery-standalone">
 {!done?<><div className="buyer-recovery-form"><span className="store-v2-kicker">01 / VERIFY ACCOUNT</span><label className="store-label" htmlFor="buyer-recovery-identity">注册邮箱 / 用户账号</label><input id="buyer-recovery-identity" className="store-input" value={identity} onChange={e=>setIdentity(e.target.value)} placeholder="输入注册邮箱或用户账号" autoComplete="username"/><label className="store-label" htmlFor="buyer-recovery-code">账号恢复码</label><input id="buyer-recovery-code" className="store-input" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="输入16位数字恢复码" inputMode="numeric" maxLength={16}/><span className="store-v2-kicker">02 / SET NEW PASSWORD</span><label className="store-label" htmlFor="buyer-recovery-password">新密码</label><input id="buyer-recovery-password" className="store-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="8–128位，恰好8位也可以" minLength={8} maxLength={128} autoComplete="new-password"/><label className="store-label" htmlFor="buyer-recovery-confirm">确认新密码</label><input id="buyer-recovery-confirm" className="store-input" type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="再次输入新密码" autoComplete="new-password"/><TurnstileCaptcha key={captchaAttempt} onToken={setCaptcha} fallbackSupported={true}/><button className="btn btn--primary buyer-account-submit" disabled={busy||!identity.trim()||!code.trim()||password.length<8||password.length>128||!confirm} onClick={submit}>{busy?<LoadingIndicator label="正在验证恢复码并重置密码" variant="inline"/>:'验证恢复码并重置密码'}</button></div><div className="buyer-recovery-warning buyer-recovery-page-note">每个恢复码只能使用一次。恢复码生成入口位于登录后「用户中心 → 账号安全」。若没有提前生成并保存恢复码，目前无法通过邮箱发送验证码找回密码，因为平台尚未配置邮件发送服务。</div></>:<div className="buyer-recovery-complete"><span className="buyer-center-avatar">✓</span><h2>密码重置成功</h2><p>新密码已经生效。请返回登录界面，使用新密码登录。</p><a className="btn btn--primary buyer-account-submit" href="#/buyer-account?mode=login">返回账号登录 →</a></div>}
 {notice&&<p className="store-message" role="status">{notice}</p>}<a className="buyer-recovery-link" href="#/buyer-account?mode=login">返回账号登录</a><a className="store-merchant-entry" href={returnTarget}>返回商城 ↗</a>
 </section></div></main>
}
