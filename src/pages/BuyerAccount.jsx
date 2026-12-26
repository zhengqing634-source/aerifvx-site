import React,{useEffect,useState} from 'react'
import {useLocation} from 'react-router-dom'
import TurnstileCaptcha from '../components/TurnstileCaptcha'
import LoadingIndicator from '../components/LoadingIndicator'
import StoreThemeToggle from '../components/StoreThemeToggle'
import '../styles/store.css'
import {saveBuyerSession,readBuyerSession,getBuyerSession,clearBuyerSession,createBrowserDeviceId} from '../services/buyerSession'
const URL='https://pgcveuohlpvygipzbqio.supabase.co',KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG',DEVICE_KEY='aerifvx_account_device_v1'
function deviceInfo(){let id='';try{id=localStorage.getItem(DEVICE_KEY)||''}catch{}if(!id){id=createBrowserDeviceId();try{localStorage.setItem(DEVICE_KEY,id)}catch{}}const platform=(navigator.userAgentData&&navigator.userAgentData.platform)||navigator.platform||'Browser device';return{device_id:id,device_model:String(platform).slice(0,120)}}
function getAccountReturnTarget(){try{const target=localStorage.getItem('aerifvx_buyer_return_to')||'';if(target==='#/game-store'||/^#\/merchant\/[A-Za-z0-9_%.-]+$/.test(target))return target}catch{}return '#/game-store'}
export default function BuyerAccount(){
 const location=useLocation()
 const returnTarget=getAccountReturnTarget()
 const [mode,setMode]=useState(()=>{try{return new URLSearchParams(window.location.hash.split('?')[1]||'').get('mode')==='register'?'register':'login'}catch{return 'login'}})
 const [method,setMethod]=useState('email'),[identity,setIdentity]=useState(''),[password,setPassword]=useState(''),[otp,setOtp]=useState(''),[captcha,setCaptcha]=useState(''),[captchaAttempt,setCaptchaAttempt]=useState(0),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[awaitingOtp,setAwaitingOtp]=useState(false)
 const [session,setSession]=useState(()=>readBuyerSession()),[codes,setCodes]=useState([])
 useEffect(()=>{
  const requestedMode=new URLSearchParams(location.search).get('mode')
  if(requestedMode!=='login'&&requestedMode!=='register')return
  setMode(requestedMode)
  setMethod('email')
  setAwaitingOtp(false)
  setNotice('')
  setIdentity('')
  setPassword('')
  setOtp('')
  setCaptcha('')
  setCaptchaAttempt(value=>value+1)
 },[location.search])
 useEffect(()=>{let active=true;getBuyerSession().then(value=>{if(active)setSession(value)}).catch(()=>{});const sync=()=>setSession(readBuyerSession());window.addEventListener('aerifvx-buyer-session',sync);window.addEventListener('storage',sync);return()=>{active=false;window.removeEventListener('aerifvx-buyer-session',sync);window.removeEventListener('storage',sync)}},[])
 async function request(action,extra={}){const active=await getBuyerSession().catch(()=>readBuyerSession());const headers={apikey:KEY,'Content-Type':'application/json'};if(active?.access_token)headers.Authorization='Bearer '+active.access_token;const r=await fetch(URL+'/functions/v1/buyer-auth',{method:'POST',headers,body:JSON.stringify({action,...deviceInfo(),captcha_proof:captcha,...extra})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'账号服务暂不可用');return d}
 function continueAfterLogin(data){const next=saveBuyerSession({...data.session,account:data.account});setSession(next);const target=localStorage.getItem('aerifvx_buyer_return_to')||'#/buyer-account';localStorage.removeItem('aerifvx_buyer_return_to');if(target!=='#/buyer-account'&&target!=='#/buyer-account?mode=login')window.location.hash=target.replace(/^#/,'')}
 async function submit(){if(mode==='register'&&(password.length<8||password.length>128))return setNotice('注册密码必须为8–128位，恰好8位也可以。');if(!captcha)return setNotice('请先完成人机验证。');setBusy(true);setNotice('');try{let d;if(mode==='register'&&method==='email'&&!awaitingOtp){d=await request('register_email',{email:identity,password});setAwaitingOtp(true);setNotice(d.message||'验证码已发送，请查收邮箱。')}else if(mode==='register'&&method==='email'&&awaitingOtp){d=await request('verify_email',{email:identity,otp});continueAfterLogin(d)}else if(mode==='register'&&method==='username'){d=await request('register_username',{username:identity,password});setMode('login');setMethod('username');setNotice(d.message||'账号已创建，请登录。')}else{d=await request('login',{identity,password});continueAfterLogin(d)}}catch(e){setNotice(e.message||'操作失败，请重试')}finally{setBusy(false);setCaptcha('');setCaptchaAttempt(v=>v+1)}}
 async function generateCodes(){if(!captcha)return setNotice('请先完成人机验证。');setBusy(true);setNotice('');try{const d=await request('create_recovery_codes');setCodes(d.codes||[]);setNotice('16位数字恢复码已生成。请立即保存；旧恢复码已全部失效。')}catch(e){setNotice(e.message||'恢复码生成失败')}finally{setBusy(false);setCaptcha('');setCaptchaAttempt(v=>v+1)}}
 function logout(){clearBuyerSession();setSession(null);setCodes([]);setNotice('已安全退出登录。')}
 const account=session?.account||{}
 return <main className="store-v2 store-ambient-page buyer-account-page"><div className="store-v2-topbar"><a className="store-v2-brand" href={returnTarget}><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>BUYER ACCOUNT / SECURE ACCESS</small></span></a><StoreThemeToggle/></div><div className="buyer-account-wrap"><header className="buyer-account-heading"><span className="store-v2-kicker">AERIFVX / BUYER IDENTITY</span><h1>{session?'用户中心':'用户账号中心'}</h1><p>{session?'管理账号安全与登录凭证。请妥善保存恢复码，避免遗失后无法找回账号。':'购买商品前，请先注册并完成安全验证。账号验证通过后自动审核开通。'}</p></header>
 <section className="buyer-account-card">
 {session?<><div className="buyer-center-overview"><span className="buyer-center-avatar">A</span><div><small>ACCOUNT STATUS / ACTIVE</small><h2>{account.username||account.email||'AeRifvX 用户'}</h2><p>{account.login_mode==='username_password'?'账号密码登录':account.email||'普通用户账号'}</p></div><button type="button" className="store-v2-logout" onClick={logout}>退出登录</button></div>
 <div className="buyer-center-section"><div><span className="store-v2-kicker">01 / ACCOUNT SECURITY</span><h3>账号恢复码</h3><p>恢复码用于无法登录时重置密码。每个账号仅保留一组16位数字恢复码，使用后立即失效；重新生成会使旧恢复码失效。</p></div><TurnstileCaptcha key={captchaAttempt} onToken={setCaptcha}/><button className="btn btn--primary buyer-account-submit" disabled={busy} onClick={generateCodes}>{busy?<LoadingIndicator label="正在生成安全恢复码" variant="inline"/>:'生成 / 重新生成恢复码'}</button>{codes.length>0&&<div className="buyer-recovery-codes"><div className="buyer-recovery-warning">请立即保存这组16位数字恢复码。离开此页面后不会再次显示。</div><div className="buyer-recovery-grid">{codes.map(code=><code key={code}>{code}</code>)}</div><button type="button" className="store-v2-logout" onClick={()=>{navigator.clipboard?.writeText(codes.join('\n'));setNotice('已请求复制恢复码；请确认剪贴板内容并妥善保管。')}}>复制全部恢复码</button></div>}</div>
 <div className="buyer-center-section buyer-center-help"><span className="store-v2-kicker">02 / ACCOUNT HELP</span><h3>账号安全提示</h3><ul><li>恢复码只显示一次，请保存在安全位置。</li><li>不要将恢复码发送给任何人，包括自称平台客服的人员。</li><li>每次恢复密码仅能使用一个恢复码，使用后立即失效。</li><li>遗失全部恢复码时，目前需要保持登录状态重新生成。</li></ul></div>
 <a className="store-merchant-entry" href={returnTarget}>返回商城 ↗</a></>:<>
 <div className="buyer-account-tabs"><button className={mode==='login'?'active':''} onClick={()=>{setMode('login');setAwaitingOtp(false);setNotice('')}}>账号登录</button><button className={mode==='register'?'active':''} onClick={()=>{setMode('register');setAwaitingOtp(false);setNotice('')}}>注册账号</button></div>
 {(mode==='login'||mode==='register')&&!awaitingOtp&&<div className="buyer-account-tabs buyer-account-method"><button className={method==='email'?'active':''} onClick={()=>setMethod('email')}>{mode==='login'?'邮箱 + 密码登录':'邮箱验证码注册'}</button><button className={method==='username'?'active':''} onClick={()=>setMethod('username')}>{mode==='login'?'用户账号 + 密码登录':'账号密码注册'}</button></div>}
 <label className="store-label" htmlFor="buyer-identity">{method==='email'?'邮箱地址':'用户账号'}</label><input id="buyer-identity" className="store-input" value={identity} onChange={e=>setIdentity(e.target.value)} placeholder={method==='email'?'name@example.com':'4–24位小写字母、数字或下划线'} autoComplete="username"/>
 <label className="store-label" htmlFor="buyer-password">登录密码</label><input id="buyer-password" className="store-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={mode==='register'?8:undefined} maxLength={128} placeholder={mode==='register'?'8–128位，恰好8位即可':'输入登录密码'} autoComplete={mode==='login'?'current-password':'new-password'}/>
 {awaitingOtp&&<><label className="store-label" htmlFor="buyer-otp">邮箱验证码</label><input id="buyer-otp" className="store-input" inputMode="numeric" value={otp} onChange={e=>setOtp(e.target.value)} placeholder="输入邮箱收到的验证码"/></>}
 <TurnstileCaptcha key={captchaAttempt} onToken={setCaptcha}/><button className="btn btn--primary buyer-account-submit" disabled={busy||!identity.trim()||!password||(awaitingOtp&&!otp.trim())} onClick={submit}>{busy?<LoadingIndicator label={awaitingOtp?'正在验证账号并自动审核':'正在安全验证'} variant="inline"/>:awaitingOtp?'验证邮箱并开通账号':mode==='register'?'创建账号并自动审核':'登录用户账号 →'}</button>
 {mode==='login'&&!awaitingOtp&&<a className="buyer-recovery-link" href="#/buyer-password-recovery">忘记密码？独立找回密码 →</a>}
 <p className="store-note">同一浏览器设备标识最多绑定4个普通用户/商家账号；清除浏览器数据或更换浏览器可能改变设备标识。支持邮箱+密码、用户账号+密码登录；邮箱验证码注册和账号密码注册均保留。开发商管理员账号不适用此入口。</p><a className="store-merchant-entry" href="#/game-store">返回游戏工具商城 ↗</a></>}
 {notice&&<p className="store-message" role="status">{notice}</p>}
 </section></div></main>
}
