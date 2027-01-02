import React,{useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {createPortal} from 'react-dom'
import useAnnouncements from '../hooks/useAnnouncements'
import { NewYearCard } from './NewYear'
import {readBuyerSession,BUYER_SESSION_EVENT} from '../services/buyerSession'

const CONSENT_PREFIX='aerifvx_store_consent_v1:'
const GUEST_KEY='aerifvx_store_consent_guest_v1'
const SUPABASE_URL='https://pgcveuohlpvygipzbqio.supabase.co'
const SUPABASE_KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const DEVELOPER_ADMIN_EMAIL='zhengqing634@gmail.com'

function readDeveloperSession(){
 try{
  const value=JSON.parse(localStorage.getItem('aerifvx_store_session')||'null')
  return value&&typeof value.access_token==='string'&&value.access_token?value:null
 }catch{return null}
}
async function verifyDeveloperAdmin(session){
 if(!session?.access_token)return false
 const controller=new AbortController()
 const timeoutId=window.setTimeout(()=>controller.abort(),8000)
 try{
  const response=await fetch(SUPABASE_URL+'/auth/v1/user',{
   method:'GET',
   cache:'no-store',
   headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+session.access_token},
   signal:controller.signal
  })
  if(!response.ok)return false
  const user=await response.json()
  return String(user?.email||'').trim().toLowerCase()===DEVELOPER_ADMIN_EMAIL&&!!(user.email_confirmed_at||user.confirmed_at)
 }catch{return false}
 finally{window.clearTimeout(timeoutId)}
}
function readAccepted(accountId){
 try{return accountId?localStorage.getItem(CONSENT_PREFIX+accountId)==='accepted':sessionStorage.getItem(GUEST_KEY)==='accepted'}catch{return false}
}
export default function ShopAccessGate({buyerSession}){
 const announcements = useAnnouncements()
 const [buyer,setBuyer]=useState(()=>buyerSession||readBuyerSession())
 const [,setRevision]=useState(0)
 const [declined,setDeclined]=useState(false)
 const [adminStatus,setAdminStatus]=useState(()=>readDeveloperSession()?'checking':'none')
 const currentBuyer=buyerSession!==undefined?buyerSession:buyer
 const accountId=currentBuyer?.account?.id||currentBuyer?.account?.user_id||currentBuyer?.user?.id||''
 const accepted=readAccepted(accountId)
 const gateVisible=adminStatus!=='verified'&&!accepted

 useEffect(()=>{
  if(!gateVisible)return
  const previousOverflow=document.body.style.overflow
  document.body.style.overflow='hidden'
  return()=>{document.body.style.overflow=previousOverflow}
 },[gateVisible])

 useEffect(()=>{
  if(buyerSession!==undefined)setBuyer(buyerSession||null)
 },[buyerSession])
 useEffect(()=>{setDeclined(false)},[accountId])
 useEffect(()=>{
  const syncBuyer=()=>setBuyer(readBuyerSession())
  window.addEventListener(BUYER_SESSION_EVENT,syncBuyer)
  window.addEventListener('storage',syncBuyer)
  return()=>{window.removeEventListener(BUYER_SESSION_EVENT,syncBuyer);window.removeEventListener('storage',syncBuyer)}
 },[])
 useEffect(()=>{
  let active=true
  const check=async()=>{
   const session=readDeveloperSession()
   if(!session){setAdminStatus('none');return}
   setAdminStatus('checking')
   const valid=await verifyDeveloperAdmin(session)
   if(active)setAdminStatus(valid?'verified':'none')
  }
  check()
  const sync=()=>check()
  window.addEventListener('storage',sync)
  window.addEventListener('aerifvx-store-admin-session',sync)
  return()=>{active=false;window.removeEventListener('storage',sync);window.removeEventListener('aerifvx-store-admin-session',sync)}
 },[])

 if(adminStatus==='verified'||accepted)return null
 function agree(){
  try{if(accountId)localStorage.setItem(CONSENT_PREFIX+accountId,'accepted');else sessionStorage.setItem(GUEST_KEY,'accepted')}catch{}
  setDeclined(false)
  setRevision(value=>value+1)
 }
 return createPortal(<div className="arx-consent-backdrop" role="presentation">
  <section className="arx-consent-panel" role="dialog" aria-modal="true" aria-labelledby="arx-consent-title">
   {adminStatus==='checking'?<>
    <span className="arx-consent-kicker">AERIFVX / SECURE ACCESS CHECK</span>
    <h1 id="arx-consent-title">正在核验管理员身份</h1>
    <p className="arx-consent-lead">正在向 AeRifvX 身份服务核验登录凭证。未完成核验前不会跳过公告确认。</p>
    <div className="arx-consent-status">身份核验中，请稍候…</div>
   </>:declined?<div className="arx-consent-declined">
    <span className="arx-consent-kicker">ACCESS UNAVAILABLE</span>
    <h1 id="arx-consent-title">您已拒绝本店使用协议</h1>
    <p>当前店铺功能已停止提供。若要继续使用，请重新进入店铺并完成公告及协议确认。</p>
    <Link className="arx-consent-refuse arx-consent-exit" to="/home">返回 AeRifvX 官网首页</Link>
   </div>:<>
    <span className="arx-consent-status">未完成 · 请先阅读公告并确认合规协议</span>
    <span className="arx-consent-kicker">AERIFVX / STORE NOTICE & COMPLIANCE</span>
    <h1 id="arx-consent-title">欢迎使用 AeRifvX 商城</h1>
    <p className="arx-consent-lead">在继续浏览和使用店铺功能前，请先阅读最新公告及合规使用说明。</p>
    <div className="arx-consent-scroll">
     {announcements[0]?.year ? <NewYearCard compact key={announcements[0].id} notice={announcements[0]} /> : <section className="arx-consent-section"><h2>平台公告</h2>{announcements.slice(0,2).map(item=><article key={item.id}><h3>{item.title}</h3><small>{item.date} · {item.category}</small><p>{item.summary}</p>{(item.body||[]).slice(0,3).map((paragraph,index)=><p key={index} className="arx-consent-announcement-body">{paragraph}</p>)}<Link className="arx-consent-news-link" to={'/news/'+item.id}>查看完整公告 →</Link></article>)}</section>}
     <section className="arx-consent-section"><h2>合规使用协议</h2>
      <ol>
       <li><b>真实信息与账户安全：</b>请使用本人有权使用的账号和联系方式，妥善保管登录凭证，不得冒用他人身份或转让、共享账号造成风险。</li>
       <li><b>合法合规使用：</b>不得利用商城从事违法活动、侵犯知识产权、欺诈、洗钱、传播恶意程序或侵害他人合法权益的行为。</li>
       <li><b>商品与服务边界：</b>购买前请核对商品说明、价格、适用范围和交付方式。涉及游戏辅助或软件工具的，应遵守适用法律、游戏规则及第三方平台协议；不得将商品用于作弊、破坏公平竞争或规避安全机制等违规用途。</li>
       <li><b>订单与付款：</b>请按订单实际金额付款，并提交真实交易凭证。平台需核验付款后才会审核订单及交付商品；提交付款信息不等于付款已确认。</li>
       <li><b>风险与第三方服务：</b>数字商品、软件兼容性及第三方平台服务可能存在变化。请勿向任何人提供密码、短信验证码、钱包私钥或助记词。</li>
       <li><b>信息处理：</b>订单履行、账号安全和售后处理可能需要使用必要的账号、联系、订单及设备技术信息。详情请阅读 <Link to="/privacy">隐私与安全说明</Link>。</li>
       <li><b>违规处理：</b>对涉嫌违法、欺诈、滥用或违反商品规则的行为，平台可在适用规则和法律范围内限制相关功能、暂停订单处理或进行必要核查。</li>
      </ol>
      <p className="arx-consent-disclaimer">本协议用于说明商城使用边界，不替代具体商品合同或适用法律要求。若您不同意，请选择拒绝并停止使用店铺功能。</p>
     </section>
    </div>
    <div className="arx-consent-actions"><button type="button" className="arx-consent-refuse" onClick={()=>setDeclined(true)}>拒绝并退出</button><button type="button" className="arx-consent-accept" onClick={agree}>我已阅读并同意，继续使用</button></div>
    <p className="arx-consent-foot">同一账号同意一次即可；退出该账号后，下次登录需重新确认。仅经服务器核验的开发商管理员账号不受此提示限制。</p>
   </>}
  </section>
 </div>,document.body)
}
