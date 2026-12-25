import React,{useState} from 'react'
import TurnstileCaptcha from '../components/TurnstileCaptcha'
import LoadingIndicator from '../components/LoadingIndicator'
import StoreThemeToggle from '../components/StoreThemeToggle'
import '../styles/store.css'
import { saveBuyerSession, createBrowserDeviceId } from '../services/buyerSession'
const URL='https://pgcveuohlpvygipzbqio.supabase.co',KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG',DEVICE_KEY='aerifvx_account_device_v1'
function deviceInfo(){let id='';try{id=localStorage.getItem(DEVICE_KEY)||''}catch{}if(!id){id=createBrowserDeviceId();try{localStorage.setItem(DEVICE_KEY,id)}catch{}}const platform=(navigator.userAgentData&&navigator.userAgentData.platform)||navigator.platform||'Browser device';return{device_id:id,device_model:String(platform).slice(0,120)}}
export default function BuyerAccount(){
 const [mode,setMode]=useState(()=>{try{return new URLSearchParams(window.location.hash.split('?')[1]||'').get('mode')==='register'?'register':'login'}catch{return 'login'}}),[method,setMethod]=useState('email'),[identity,setIdentity]=useState(''),[password,setPassword]=useState(''),[otp,setOtp]=useState(''),[captcha,setCaptcha]=useState(''),[captchaAttempt,setCaptchaAttempt]=useState(0),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[awaitingOtp,setAwaitingOtp]=useState(false)
 async function request(action,extra={}){const r=await fetch(URL+'/functions/v1/buyer-auth',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action,...deviceInfo(),captcha_proof:captcha,...extra})});const d=await r.json();if(!r.ok)throw new Error(d.error||'账号服务暂不可用');return d}
 function continueAfterLogin(data){saveBuyerSession({...data.session,account:data.account});const target=localStorage.getItem('aerifvx_buyer_return_to')||'#/game-store';localStorage.removeItem('aerifvx_buyer_return_to');window.location.hash=target.replace(/^#/,'')}
 async function submit(){if(!captcha)return setNotice('请先完成人机验证。');setBusy(true);setNotice('');try{
  let d;
  if(mode==='register'&&method==='email'&&!awaitingOtp){d=await request('register_email',{email:identity,password});setAwaitingOtp(true);setNotice(d.message||'验证码已发送，请查收邮箱。')}
  else if(mode==='register'&&method==='email'&&awaitingOtp){d=await request('verify_email',{email:identity,otp});continueAfterLogin(d)}
  else if(mode==='register'&&method==='username'){d=await request('register_username',{username:identity,password});setMode('login');setMethod('username');setNotice(d.message||'账号已创建，请重新验证后登录。')}
  else {d=await request('login',{identity,password});continueAfterLogin(d)}
 }catch(e){setNotice(e.message||'操作失败，请重试')}finally{setBusy(false);setCaptcha('');setCaptchaAttempt(v=>v+1)}}
 return <main className="store-v2 store-ambient-page buyer-account-page"><div className="store-v2-topbar"><a className="store-v2-brand" href="#/game-store"><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>BUYER ACCOUNT / SECURE ACCESS</small></span></a><StoreThemeToggle/></div><div className="buyer-account-wrap"><header className="buyer-account-heading"><span className="store-v2-kicker">AERIFVX / BUYER IDENTITY</span><h1>用户账号中心</h1><p>购买商品前，请先注册并完成安全验证。账号验证通过后自动审核开通。</p></header><section className="buyer-account-card">
  <div className="buyer-account-tabs"><button className={mode==='login'?'active':''} onClick={()=>{setMode('login');setAwaitingOtp(false);setNotice('')}}>账号登录</button><button className={mode==='register'?'active':''} onClick={()=>{setMode('register');setAwaitingOtp(false);setNotice('')}}>注册账号</button></div>
  {(mode==='login'||mode==='register')&&!awaitingOtp&&<div className="buyer-account-tabs buyer-account-method"><button className={method==='email'?'active':''} onClick={()=>setMethod('email')}>{mode==='login'?'邮箱 + 密码登录':'邮箱验证码注册'}</button><button className={method==='username'?'active':''} onClick={()=>setMethod('username')}>{mode==='login'?'用户账号 + 密码登录':'账号密码注册'}</button></div>}
  <label className="store-label" htmlFor="buyer-identity">{method==='email'?'邮箱地址':'用户账号'}</label><input id="buyer-identity" className="store-input" value={identity} onChange={e=>setIdentity(e.target.value)} placeholder={method==='email'?'name@example.com':'4–24位小写字母、数字或下划线'} autoComplete="username"/>
  <label className="store-label" htmlFor="buyer-password">登录密码</label><input id="buyer-password" className="store-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="至少8位" autoComplete={mode==='login'?'current-password':'new-password'}/>
  {awaitingOtp&&<><label className="store-label" htmlFor="buyer-otp">邮箱验证码</label><input id="buyer-otp" className="store-input" inputMode="numeric" value={otp} onChange={e=>setOtp(e.target.value)} placeholder="输入邮箱收到的验证码"/></>}
  <TurnstileCaptcha key={captchaAttempt} onToken={setCaptcha}/>
  <button className="btn btn--primary buyer-account-submit" disabled={busy||!identity.trim()||!password||(awaitingOtp&&!otp.trim())} onClick={submit}>{busy?<LoadingIndicator label={awaitingOtp?'正在验证账号并自动审核':'正在安全验证'} variant="inline"/>:awaitingOtp?'验证邮箱并开通账号':mode==='register'?'创建账号并自动审核':'登录用户账号 →'}</button>
  {awaitingOtp&&<LoadingIndicator label="等待邮箱验证码 · 验证通过后自动审核开通" variant="bar"/>}{notice&&<p className="store-message" role="status">{notice}</p>}
  <p className="store-note">同一浏览器设备标识最多绑定2个普通用户/商家账号；清除浏览器数据或更换浏览器可能改变设备标识。支持邮箱+密码、用户账号+密码登录；邮箱验证码注册和账号密码注册均保留。开发商管理员账号不适用此入口。</p>
  <a className="store-merchant-entry" href="#/game-store">返回游戏工具商城 ↗</a>
 </section></div></main>
}