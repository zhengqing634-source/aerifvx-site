import React,{useState} from 'react'
import TurnstileCaptcha from '../components/TurnstileCaptcha'
import LoadingIndicator from '../components/LoadingIndicator'
import StoreThemeToggle from '../components/StoreThemeToggle'
import '../styles/store.css'
import {getAccountDeviceInfo} from '../services/accountDevice'
import { fetchWithTimeout } from '../services/network'

const URL='https://pgcveuohlpvygipzbqio.supabase.co'
const KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const DOMAIN='merchant.aerifvx.com'

export default function MerchantAdminLogin(){
 const [identity,setIdentity]=useState('')
 const [password,setPassword]=useState('')
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const [captchaToken,setCaptchaToken]=useState('')
 const [captchaAttempt,setCaptchaAttempt]=useState(0)
 const [failedAttempts,setFailedAttempts]=useState(0)
 const [lockedUntil,setLockedUntil]=useState(0)
 async function login(){
  const value=identity.trim().toLowerCase()
  if(!value||!password)return setNotice('请输入注册店铺时使用的邮箱 / 商家账号和密码。')
  if(Date.now()<lockedUntil)return setNotice('密码错误次数过多，账号已锁定，请稍后再试。')
  if(!captchaToken)return setNotice('请先完成人机验证。')
  setBusy(true);setNotice('')
  try{
   const response=await fetchWithTimeout(URL+'/functions/v1/merchant-login',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({identity:value,password,captcha_proof:captchaToken,...getAccountDeviceInfo()})})
   const result=await response.json()
   setCaptchaToken('');setCaptchaAttempt(v=>v+1)
   if(!response.ok||!result.session?.access_token){
    if(result.code==='ACCOUNT_LOCKED'){setLockedUntil(Date.now()+Number(result.retry_after_seconds||600)*1000);setFailedAttempts(5)}
    else if(result.code==='INVALID_CREDENTIALS')setFailedAttempts(Number(result.failed_attempts||0))
    throw Error(result.error||'登录失败，请检查账号密码。')
   }
   setFailedAttempts(0);setLockedUntil(0)
   const session=result.session
   const profileResponse=await fetchWithTimeout(URL+'/functions/v1/merchant-portal',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'profile'})})
   const profile=await profileResponse.json()
   if(!profileResponse.ok||!profile.merchant?.id)throw Error(profile.error||'该账号尚未绑定商家店铺，无法进入商家管理中心。')
   const next={...session,merchant_slug:profile.merchant.slug}
   localStorage.setItem('aerifvx_merchant_session',JSON.stringify(next))
   window.dispatchEvent(new Event('aerifvx-merchant-session'))
   setNotice('登录成功，正在进入本店管理审核中心…')
   window.location.hash='#/game-store-merchant'
  }catch(e){setNotice(e.message||'登录失败，请稍后重试。')}
  finally{setCaptchaToken('');setCaptchaAttempt(v=>v+1);setBusy(false)}
 }
 return <main className="merchant-public store-ambient-page merchant-admin-login-page"><div className="merchant-admin-login-topbar"><a href="#/game-store-merchant" className="merchant-admin-login-brand">AeRifvX <small>MERCHANT ADMIN</small></a><StoreThemeToggle/></div><div className="merchant-public-inner" style={{maxWidth:620}}>
  <header className="merchant-public-head"><span>AERIFVX / MERCHANT ADMIN</span><h1>商家管理审核登录</h1><p>使用注册店铺时的邮箱或商家账号与密码登录。此入口仅供已注册商家使用，不提供注册功能。</p></header>
  <section className="store-account merchant-login-panel" style={{marginTop:28}}>
   <label className="store-label" htmlFor="merchant-admin-identity">注册邮箱 / 商家账号</label>
   <input id="merchant-admin-identity" className="store-input" value={identity} onChange={e=>setIdentity(e.target.value)} autoComplete="username" placeholder="邮箱地址或商家账号"/>
   <label className="store-label" htmlFor="merchant-admin-password">登录密码</label>
   <input id="merchant-admin-password" className="store-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" onKeyDown={e=>{if(e.key==='Enter'&&!busy)login()}} placeholder="输入注册店铺时设置的密码"/>
   <TurnstileCaptcha key={captchaAttempt} onToken={setCaptchaToken} fallbackSupported={false}/>
   <button className="btn btn--primary" style={{width:'100%',marginTop:18}} disabled={busy||!identity.trim()||!password||!captchaToken} onClick={login}>{busy?<LoadingIndicator label="正在登录并验证账号" variant="inline"/>:'登录商家管理中心 →'}</button>
   {notice&&<p className="store-message" role="status">{notice}</p>}{failedAttempts>0&&lockedUntil===0&&<p className="store-note">密码错误 {failedAttempts}/5 次，还可尝试 {Math.max(0,5-failedAttempts)} 次。</p>}{lockedUntil>Date.now()&&<p className="store-note">账号已锁定，请等待10分钟后再试。</p>}
   <p className="store-note">登录后仅能查看和管理当前账号所属店铺。商家审核状态、商品、收款码及订单信息以服务器数据为准。</p>
   <a className="store-merchant-entry" href="#/game-store-merchant">返回商家入驻中心 ↗</a>
  </section>
 </div></main>
}
