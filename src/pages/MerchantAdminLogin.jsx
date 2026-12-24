import React,{useState} from 'react'
import TurnstileCaptcha from '../components/TurnstileCaptcha'
import '../styles/store.css'

const URL='https://pgcveuohlpvygipzbqio.supabase.co'
const KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const DOMAIN='merchant.aerifvx.com'

export default function MerchantAdminLogin(){
 const [identity,setIdentity]=useState('')
 const [password,setPassword]=useState('')
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const [captchaToken,setCaptchaToken]=useState('')
 async function login(){
  const value=identity.trim().toLowerCase()
  if(!value||!password)return setNotice('请输入注册店铺时使用的邮箱 / 商家账号和密码。')
  if(!captchaToken)return setNotice('请先完成人机验证。')
  const email=value.includes('@')?value:value+'@'+DOMAIN
  setBusy(true);setNotice('');setCaptchaToken('')
  try{
   const auth=await fetch(URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password,gotrue_meta_security:{captcha_token:captchaToken}})})
   const session=await auth.json()
   if(!auth.ok||!session.access_token)throw Error(/invalid login credentials/i.test(session.msg||session.message||session.error_description||'')?'账号或密码不正确，请使用注册店铺时的登录凭证。':session.msg||session.message||session.error_description||'登录失败，请检查账号密码。')
   const response=await fetch(URL+'/functions/v1/merchant-portal',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'profile'})})
   const profile=await response.json()
   if(!response.ok||!profile.merchant?.id)throw Error(profile.error||'该账号尚未绑定商家店铺，无法进入商家管理中心。')
   const next={...session,merchant_slug:profile.merchant.slug}
   localStorage.setItem('aerifvx_merchant_session',JSON.stringify(next))
   window.dispatchEvent(new Event('aerifvx-merchant-session'))
   setNotice('登录成功，正在进入本店管理审核中心…')
   window.location.hash='#/game-store-merchant'
  }catch(e){setNotice(e.message||'登录失败，请稍后重试。')}
  finally{setBusy(false)}
 }
 return <main className="merchant-public"><div className="merchant-public-inner" style={{maxWidth:620}}>
  <header className="merchant-public-head"><span>AERIFVX / MERCHANT ADMIN</span><h1>商家管理审核登录</h1><p>使用注册店铺时的邮箱或商家账号与密码登录。此入口仅供已注册商家使用，不提供注册功能。</p></header>
  <section className="store-account" style={{marginTop:28}}>
   <label className="store-label" htmlFor="merchant-admin-identity">注册邮箱 / 商家账号</label>
   <input id="merchant-admin-identity" className="store-input" value={identity} onChange={e=>setIdentity(e.target.value)} autoComplete="username" placeholder="邮箱地址或商家账号"/>
   <label className="store-label" htmlFor="merchant-admin-password">登录密码</label>
   <input id="merchant-admin-password" className="store-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" onKeyDown={e=>{if(e.key==='Enter'&&!busy)login()}} placeholder="输入注册店铺时设置的密码"/>
   <TurnstileCaptcha siteKey="0x4AAAAAAG_m5c6VyGK-VzWb" onToken={setCaptchaToken}/>
   <button className="btn btn--primary" style={{width:'100%',marginTop:18}} disabled={busy||!identity.trim()||!password||!captchaToken} onClick={login}>{busy?'正在验证账号…':'登录商家管理中心 →'}</button>
   {notice&&<p className="store-message" role="status">{notice}</p>}
   <p className="store-note">登录后仅能查看和管理当前账号所属店铺。商家审核状态、商品、收款码及订单信息以服务器数据为准。</p>
   <a className="store-merchant-entry" href="#/game-store-merchant">返回商家入驻中心 ↗</a>
  </section>
 </div></main>
}
