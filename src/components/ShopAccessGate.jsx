import React,{useEffect,useMemo,useState} from 'react'
import {announcements} from '../data/siteData'

const CONSENT_PREFIX='aerifvx_store_consent_v1:'
const GUEST_KEY='aerifvx_store_consent_guest_v1'
function hasAdminSession(){
 try{
  for(const key of ['aerifvx_store_session','aerifvx_merchant_session']){
   const value=JSON.parse(localStorage.getItem(key)||'null')
   if(value?.access_token&&value?.user?.id)return true
  }
 }catch{}
 return false
}
export default function ShopAccessGate({buyerSession}){
 const accountId=buyerSession?.account?.id||buyerSession?.account?.user_id||buyerSession?.user?.id||''
 const admin=useMemo(()=>hasAdminSession(),[buyerSession])
 const readAccepted=()=>{
  if(admin)return true
  try{return accountId?localStorage.getItem(CONSENT_PREFIX+accountId)==='accepted':sessionStorage.getItem(GUEST_KEY)==='accepted'}catch{return false}
 }
 // 同步读取本地同意状态：首次渲染就显示前置协议，不等页面数据加载或 effect 执行。
 const [accepted,setAccepted]=useState(readAccepted)
 const [declined,setDeclined]=useState(false)
 useEffect(()=>{setAccepted(readAccepted());setDeclined(false)},[accountId,admin])
 if(admin||accepted)return null
 function agree(){
  try{if(accountId)localStorage.setItem(CONSENT_PREFIX+accountId,'accepted');else sessionStorage.setItem(GUEST_KEY,'accepted')}catch{}
  setAccepted(true)
 }
 return <div className="arx-consent-backdrop" role="presentation">
  <section className="arx-consent-panel" role="dialog" aria-modal="true" aria-labelledby="arx-consent-title">
   {declined?<div className="arx-consent-declined"><span className="arx-consent-kicker">ACCESS UNAVAILABLE</span><h1 id="arx-consent-title">目前无法提供服务</h1><p>您尚未同意本店公告及合规使用协议。若要继续使用，请重新进入店铺并完成确认。</p></div>:<>
    <span className="arx-consent-status">未完成 · 请先阅读公告并确认合规协议</span>
    <span className="arx-consent-kicker">AERIFVX / STORE NOTICE & COMPLIANCE</span>
    <h1 id="arx-consent-title">欢迎使用 AeRifvX 商城</h1>
    <p className="arx-consent-lead">在继续浏览和使用店铺功能前，请先阅读最新公告及合规使用说明。</p>
    <div className="arx-consent-scroll">
     <section className="arx-consent-section"><h2>平台公告</h2>{announcements.slice(0,2).map(item=><article key={item.id}><h3>{item.title}</h3><small>{item.date} · {item.category}</small><p>{item.summary}</p>{(item.body||[]).slice(0,3).map((paragraph,index)=><p key={index} className="arx-consent-announcement-body">{paragraph}</p>)}<a className="arx-consent-news-link" href={'#/news/'+item.id}>查看完整公告 →</a></article>)}</section>
     <section className="arx-consent-section"><h2>合规使用协议</h2>
      <ol>
       <li><b>真实信息与账户安全：</b>请使用本人有权使用的账号和联系方式，妥善保管登录凭证，不得冒用他人身份或转让、共享账号造成风险。</li>
       <li><b>合法合规使用：</b>不得利用商城从事违法活动、侵犯知识产权、欺诈、洗钱、传播恶意程序或侵害他人合法权益的行为。</li>
       <li><b>商品与服务边界：</b>购买前请核对商品说明、价格、适用范围和交付方式。涉及游戏辅助或软件工具的，应遵守适用法律、游戏规则及第三方平台协议；不得将商品用于作弊、破坏公平竞争或规避安全机制等违规用途。</li>
       <li><b>订单与付款：</b>请按订单实际金额付款，并提交真实交易凭证。平台需核验付款后才会审核订单及交付商品；提交付款信息不等于付款已确认。</li>
       <li><b>风险与第三方服务：</b>数字商品、软件兼容性及第三方平台服务可能存在变化。请勿向任何人提供密码、短信验证码、钱包私钥或助记词。</li>
       <li><b>信息处理：</b>订单履行、账号安全和售后处理可能需要使用必要的账号、联系、订单及设备技术信息。详情请阅读 <a href="#/privacy" target="_blank" rel="noreferrer">隐私与安全说明</a>。</li>
       <li><b>违规处理：</b>对涉嫌违法、欺诈、滥用或违反商品规则的行为，平台可在适用规则和法律范围内限制相关功能、暂停订单处理或进行必要核查。</li>
      </ol>
      <p className="arx-consent-disclaimer">本协议用于说明商城使用边界，不替代具体商品合同或适用法律要求。若您不同意，请选择拒绝并停止使用店铺功能。</p>
     </section>
    </div>
    <div className="arx-consent-actions"><button type="button" className="arx-consent-refuse" onClick={()=>setDeclined(true)}>拒绝并退出</button><button type="button" className="arx-consent-accept" onClick={agree}>我已阅读并同意，继续使用</button></div>
    <p className="arx-consent-foot">同一账号同意一次即可；退出该账号后，下次登录需重新确认。管理员账号不受此提示限制。</p>
   </>}
  </section>
 </div>
}
