import StoreGreeting from '../components/NewYear'
import { connectivity } from '../services/reachability'
import {storeOrigin} from '../services/storeOrigin'
import useDialogFocus from '../hooks/useDialogFocus'
import OrderProgress,{awaitingPayment} from '../components/OrderProgress'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {createPortal} from 'react-dom'
import {useParams} from 'react-router-dom'
import useSEO from '../hooks/useSEO'
import '../styles/store.css'
import StoreThemeToggle from '../components/StoreThemeToggle'
import LoadingIndicator from '../components/LoadingIndicator'
import { readBuyerSession, getBuyerSession, BUYER_SESSION_EVENT, buyerAuthenticatedFetch, clearBuyerSession } from '../services/buyerSession'
import QuickPaymentModal from '../components/QuickPaymentModal'
import ShopAccessGate from '../components/ShopAccessGate'
import useStoreInteractionEffects from '../hooks/useStoreInteractionEffects'
import { fetchJsonWithTimeout } from '../services/network'
const URL='https://pgcveuohlpvygipzbqio.supabase.co',KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const DEV={wechat:'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/wechat-qr.png',alipay:'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg'}
// Tiny in-tab cache: avoids repeat cold reads when a visitor navigates back to a merchant page.
const storefrontMemoryCache = new Map()
const refreshError='店铺信息暂时无法刷新，当前页面内容仍保留。'
export default function MerchantStorefront(){
 const {slug}=useParams()
 return <MerchantShop key={slug} slug={slug}/>
}

function MerchantShop({slug}){
 useStoreInteractionEffects()
 const hasStore=useRef(false)
 const [store,setStore]=useState(null),[products,setProducts]=useState([]),[catalogMode,setCatalogMode]=useState('developer_fallback'),[qr,setQr]=useState(DEV),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState(''),[email,setEmail]=useState(''),[method,setMethod]=useState('wechat'),[order,setOrder]=useState(null),[reference,setReference]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[filesOpen,setFilesOpen]=useState(false),[activeGame,setActiveGame]=useState('全部'),[quickPaymentOpen,setQuickPaymentOpen]=useState(false),[quickPaymentMethod,setQuickPaymentMethod]=useState('wechat'),[detailProduct,setDetailProduct]=useState(null)
 const storefrontRequestRef=useRef(null),lastStorefrontLoadRef=useRef(0)
 const product=useMemo(()=>products.find(p=>p.product_id===selected)||products[0]||null,[products,selected])
 const licenseStartsAt=order?.license?.starts_at?Date.parse(order.license.starts_at):Number.NaN
 const licenseStarted=Number.isFinite(licenseStartsAt)&&licenseStartsAt<=Date.now()
 const licenseNotStarted=order?.license?.status==='not_started'||(Number.isFinite(licenseStartsAt)&&licenseStartsAt>Date.now())
 const licenseDownloadAllowed=!order?.license||(order.license.status==='active'&&licenseStarted&&Date.parse(order.license.expires_at)>Date.now())
 const [buyerSession,setBuyerSession]=useState(()=>readBuyerSession())
 useEffect(()=>{let active=true;getBuyerSession().then(value=>{if(active)setBuyerSession(value)}).catch(()=>{});const sync=()=>setBuyerSession(readBuyerSession());window.addEventListener(BUYER_SESSION_EVENT,sync);window.addEventListener('storage',sync);return()=>{active=false;window.removeEventListener(BUYER_SESSION_EVENT,sync);window.removeEventListener('storage',sync)}},[])
 const games=useMemo(()=>['全部',...Array.from(new Set(products.map(p=>p.game).filter(Boolean)))],[products])
 const visibleProducts=useMemo(()=>products.filter(p=>activeGame==='全部'||p.game===activeGame),[products,activeGame])
 useSEO({title:store?.store_name||'商家独立商城',description:store?.description||'商家独立商品平台'})
 async function load(silent=false){
  if(storefrontRequestRef.current)return storefrontRequestRef.current
  const now=Date.now()
  if(silent&&lastStorefrontLoadRef.current&&now-lastStorefrontLoadRef.current<15000)return
  if(!silent){setLoading(true);setError('')}
  const request=(async()=>{
   try{
    const cached=storefrontMemoryCache.get(slug)
    let d=cached?.data
    if(!cached||now-cached.savedAt>=4000){
     const {response,data}=await fetchJsonWithTimeout(URL+'/functions/v1/merchant-portal',{
      method:'POST',cache:'no-store',headers:{apikey:KEY,'Content-Type':'application/json'},
      body:JSON.stringify({action:'public_storefront',slug})
     },10000)
     if(!response.ok||!data?.merchant){
      if([402,403,404,410].includes(response.status)){
       storefrontMemoryCache.delete(slug)
       setError(data?.error||'店铺暂不可用')
       hasStore.current=false;setStore(null);setProducts([]);setQr(DEV)
       lastStorefrontLoadRef.current=0
       return
      }
      throw Error(data?.error||'店铺暂不可用')
     }
     d=data
     const savedAt=Date.now()
     storefrontMemoryCache.set(slug,{savedAt,data:d})
     setTimeout(()=>{
      if(storefrontMemoryCache.get(slug)?.data===d)storefrontMemoryCache.delete(slug)
     },4000)
    }
    lastStorefrontLoadRef.current=Date.now()
    setError('')
    setMessage(current=>current===refreshError?'':current)
    hasStore.current=true;setStore(d.merchant);setProducts(d.products||[]);setCatalogMode(d.catalog_mode||'developer_fallback');setQr(d.payment_qr||DEV)
    setSelected(current=>d.products?.some(item=>item.product_id===current)?current:(d.products?.[0]?.product_id||''))
   }catch(e){
    lastStorefrontLoadRef.current=0
    if(silent&&hasStore.current)setMessage(refreshError)
    else setError(e.message)
   }finally{
    if(!silent)setLoading(false)
   }
  })()
  storefrontRequestRef.current=request
  try{return await request}finally{if(storefrontRequestRef.current===request)storefrontRequestRef.current=null}
 }
 useEffect(()=>{
  try{setOrder(JSON.parse(localStorage.getItem('aerifvx_merchant_order_'+slug)||'null'))}catch{setOrder(null)}
  setSelected('')
  load()
  const refresh=()=>{if(document.visibilityState==='visible')load(true)}
  connectivity.addEventListener('restored',refresh)
  window.addEventListener('focus',refresh)
  window.addEventListener('online',refresh)
  document.addEventListener('visibilitychange',refresh)
  return()=>{
   connectivity.removeEventListener('restored',refresh)
   window.removeEventListener('focus',refresh)
   window.removeEventListener('online',refresh)
   document.removeEventListener('visibilitychange',refresh)
  }
 },[slug])
 async function createOrder(){
  if(!product)return
  if(!buyerSession?.access_token){localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug));window.location.hash='#/buyer-account?mode=login';return}
  if(product.purchase_enabled===false)return setMessage(product.purchase_note||'该商品授权尚未准备完成，暂不可购买')
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return setMessage('请填写有效联系邮箱')
  setBusy(true);setMessage('')
  try{
   const {response}=await buyerAuthenticatedFetch(URL+'/functions/v1/merchant-storefront',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'create_order',slug,product_id:product.product_id,email:email.trim(),payment_method:method})})
   if(!response){localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug));window.location.hash='#/buyer-account?mode=login';return}
   const d=await response.json()
   if(!response.ok)throw Error(d.error||(response.status===401?'当前登录凭证暂时无法验证，账号登录状态已保留。请检查网络后重试。':'订单创建失败'))
   const next={id:d.order_id,guest_token:d.guest_token,email:email.trim(),product_id:product.product_id,selected_game:product.game,payment_method:method,amount_cents:d.amount_cents,payment_review_status:'not_submitted',payment_status:'pending',payment_qr:d.payment_qr,payment_qr_source:d.payment_qr_source,merchant_store_name:d.merchant.store_name,merchant_store_slug:slug}
   localStorage.setItem('aerifvx_merchant_order_'+slug,JSON.stringify(next));localStorage.setItem('aerifvx_guest_store_order',JSON.stringify(next));setOrder(next);setReference('');setMessage('订单已创建，请扫码付款并提交支付订单号。')
  }catch(e){setMessage(e.message)}finally{setBusy(false)}
 }
 async function submitReference(){if(!reference.trim())return;setBusy(true);try{const r=await fetch(URL+'/functions/v1/merchant-storefront',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'submit_payment_reference',order_id:order.id,guest_token:order.guest_token,payment_reference:reference.trim()})}),d=await r.json();if(!r.ok)throw Error(d.error||'提交失败');const next={...order,payment_reference:reference.trim(),payment_review_status:'pending'};localStorage.setItem('aerifvx_merchant_order_'+slug,JSON.stringify(next));setOrder(next);setMessage('支付订单号已提交，正在等待平台管理员审核。')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 function openDownloads(){window.location.hash='#/merchant/'+encodeURIComponent(slug)+'/downloads'}
 function buyerLogout(){clearBuyerSession();setBuyerSession(null);setMessage('已退出用户账号。您仍可浏览本店，购买时可重新登录。')}

 async function copyStoreUrl(){const url=storeOrigin+'/#/merchant/'+encodeURIComponent(slug);let copied=false;try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);copied=true}}catch{}if(!copied){const area=document.createElement('textarea');area.value=url;area.setAttribute('readonly','');area.style.position='fixed';area.style.left='-9999px';area.style.top='0';document.body.appendChild(area);area.focus();area.select();try{copied=document.execCommand('copy')}catch{}area.remove()}setMessage(copied?'商家店铺网址已复制，可以分享给顾客。':'自动复制未成功，请长按下方店铺地址复制：'+url)}
   async function cancelOrder(){if(!order?.id||!order?.guest_token)return setMessage('订单查询凭证无效，无法取消。');if(!window.confirm('确定取消这笔尚未提交付款审核的订单吗？取消后不能恢复。'))return;setBusy(true);try{const r=await fetch(URL+'/functions/v1/merchant-storefront',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'cancel_order',order_id:order.id,guest_token:order.guest_token})}),d=await r.json();if(!r.ok)throw Error(d.error||'订单取消失败');const next={...order,...d.order};localStorage.setItem('aerifvx_merchant_order_'+slug,JSON.stringify(next));localStorage.setItem('aerifvx_guest_store_order',JSON.stringify(next));setOrder(next);setMessage('订单已取消，订单记录仍可查询。')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
  async function refresh(){if(!order?.id)return;setBusy(true);try{const r=await fetch(URL+'/functions/v1/merchant-storefront',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'lookup',order_id:order.id,guest_token:order.guest_token})}),d=await r.json();if(!r.ok)throw Error(d.error||'查询失败');const next={...order,...d.order,license:d.license||null,files:d.files||[],payment_qr:d.payment_qr,payment_qr_source:d.payment_qr_source};localStorage.setItem('aerifvx_merchant_order_'+slug,JSON.stringify(next));localStorage.setItem('aerifvx_guest_store_order',JSON.stringify(next));setOrder(next);setMessage(next.license?.status==='revoked'?'被撤销授权':next.license?.status==='not_started'||(next.license?.starts_at&&Date.parse(next.license.starts_at)>Date.now())?'授权尚未生效':next.payment_review_status==='pending'?'审核中，请耐心等待':next.payment_review_status==='rejected'?'被AeRifvX拒绝':next.delivery_status==='awaiting_integration'?'付款已核实，中央授权适配处理中，暂未开放下载':next.delivery_status==='awaiting_review'?'付款已核实，授权模式待人工确认，暂未开放下载':next.license?'审核通过，AeRifvX授权已发放':next.delivery_status==='merchant_managed'?'付款审核通过，保留商家原有授权机制；运行文件已开放下载':'订单状态已更新')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 useEffect(()=>{if(!order?.id||order.payment_review_status!=='pending')return;const t=setInterval(refresh,8000);return()=>clearInterval(t)},[order?.id,order?.payment_review_status])
 if(loading)return <main className="store-v2 merchant-store-v2">
  <ShopAccessGate buyerSession={buyerSession} />
  <div className="store-v2-topbar"><span className="store-v2-brand"><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>MERCHANT DIGITAL STORE</small></span></span><div className="store-v2-tools"><StoreThemeToggle /></div></div><div className="store-v2-loading"><div className="store-v2-loading-content"><span className="store-v2-kicker">AERIFVX / MERCHANT STORE</span><h1>正在载入商家店铺</h1><p>正在安全连接店铺数据，请稍候。</p><LoadingIndicator label="正在获取店铺与商品信息" variant="fluent-bar" /></div></div></main>
 if(error)return <main className="store-v2 merchant-store-v2"><ShopAccessGate buyerSession={buyerSession} /><div className="store-v2-topbar"><span className="store-v2-brand"><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>MERCHANT DIGITAL STORE</small></span></span><div className="store-v2-tools"><StoreThemeToggle /></div></div><section className="store-v2-error"><span className="store-v2-kicker">MERCHANT STORE / UNAVAILABLE</span><h1>{error.includes("商家服务器维护欠费")?"商家服务暂时暂停":"店铺暂不可访问"}</h1><p>{error}</p>{error.includes('商家服务器维护欠费')?<p>该店铺服务器维护服务已暂停。请联系商家处理，商家可登录管理后台查看维护费状态并提交缴费申请。</p>:<button className="btn btn--primary" onClick={()=>load()}>重新加载店铺</button>}</section></main>
 return <main className="store-v2 merchant-store-v2">
  <ShopAccessGate buyerSession={buyerSession} />
  <div className="store-v2-topbar">
   <a className="store-v2-brand" href={"#/merchant/"+encodeURIComponent(slug)} aria-label="返回当前商家店铺"><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>MERCHANT DIGITAL STORE</small></span></a>
   <div className="store-v2-tools"><StoreThemeToggle /><button type="button" className="store-v2-logout" onClick={copyStoreUrl}>分享店铺</button><a className="store-v2-logout" href="#/merchant-admin">商家入口</a>{buyerSession?.access_token?<><a className="store-v2-logout" href="#/buyer-account" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug))}>账号中心</a><button type="button" className="store-v2-logout" onClick={buyerLogout}>退出登录</button></>:<><Link className="store-v2-logout" to="/buyer-account?mode=login" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug))}>账号登录</Link><Link className="store-v2-logout" to="/buyer-account?mode=register" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug))}>注册账号</Link><a className="store-v2-logout" href="#/buyer-password-recovery" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug))}>忘记密码</a></>}</div>
  </div>
  <nav className="store-v2-actionbar arx-liquid-nav" aria-label="店铺导航">
   <a href="#merchant-home" onClick={e=>{e.preventDefault();window.scrollTo({top:0,behavior:'smooth'})}}>店铺首页</a>
   <a href="#merchant-products" onClick={e=>{e.preventDefault();document.getElementById('merchant-products')?.scrollIntoView({behavior:'smooth',block:'start'})}}>全部商品</a>
   <a href={'#/merchant/'+encodeURIComponent(slug)+'/downloads'}>订单与下载</a>
   <a href="#/merchant-admin">商家入口</a>
   <a className="store-v2-action-download" href="#merchant-checkout" onClick={e=>{e.preventDefault();document.getElementById('merchant-checkout')?.scrollIntoView({behavior:'smooth',block:'start'})}}>立即选购 ↗</a>
  </nav>
  <section className="store-v2-hero merchant-store-hero">
   <div className="store-v2-hero-copy">
    <span className="store-v2-eyebrow"><i/> AERIFVX VERIFIED MERCHANT STORE</span>
    <h1>{store?.store_name}<span>精选数字商品，为每一次体验提供便捷服务。</span></h1>
    <p>{store?.description||'欢迎访问本店独立商品平台。浏览商品、选择方案并创建订单，付款审核进度可随时查询。'}</p>
    <div className="store-v2-hero-meta"><span><b>01</b> 独立店铺</span><span><b>02</b> 在线选购</span><span><b>03</b> 订单可查</span></div>
   </div>
   <div className="store-v2-hero-art" aria-hidden="true"><div className="store-v2-orbit orbit-a"/><div className="store-v2-orbit orbit-b"/><div className="store-v2-core"><span>ARX</span><b>MERCHANT</b><small>STORE / VERIFIED</small></div><i className="store-v2-star star-a"/><i className="store-v2-star star-b"/><i className="store-v2-star star-c"/></div>
   <div className="store-v2-hero-foot"><span>STORE SYSTEM <b>ONLINE</b></span><span>免登录浏览 · 安全订单提交 · 审核后交付</span></div>
  </section>
  <StoreGreeting/>
  <section className="store-v2-catalog" id="merchant-products">
   <div className="store-v2-section-head"><div><span className="store-v2-kicker">01 / MERCHANT CATALOG</span><h2>探索店铺商品</h2><p>{catalogMode==='merchant'?'商家自有商品自动审核上架 · 商品价格以页面展示为准':'商家尚未配置独立商品目录 · 当前展示平台可用商品'}</p></div><div className="store-v2-count"><strong>{visibleProducts.length.toString().padStart(2,'0')}</strong><span>AVAILABLE ITEMS</span></div></div>
   <div className="store-v2-filter" role="group" aria-label="筛选商品类别">{games.map(game=><button key={game} type="button" className={activeGame===game?'active':''} aria-pressed={activeGame===game} onClick={()=>setActiveGame(game)}>{game}</button>)}</div>
   {visibleProducts.length?<div className="store-v2-grid">{visibleProducts.map((p,i)=><button key={p.product_id} type="button" className={'store-v2-card merchant-store-product'+(selected===p.product_id?' is-selected':'')+(p.purchase_enabled===false?' is-unavailable':'')} aria-haspopup="dialog" onClick={()=>{setDetailProduct(p);setMessage('')}}>
    <span className="merchant-public-leaf-field" aria-hidden="true">{Array.from({length:18},(_,j)=><i key={j} style={{left:`${(j*37)%95}%`,animationDelay:`-${(j*7)%13}s`,animationDuration:`${7+(j%7)}s`,'--leaf-hue':`${(j*47)%360}deg`,'--leaf-size':`${6+(j%4)*2}px`}} />)}</span>
    <span className="store-v2-card-top"><small>{String(i+1).padStart(2,'0')} / {p.game||'DIGITAL ITEM'}</small><em>LISTED</em></span>
    <span className="store-v2-card-symbol" aria-hidden="true">{p.image_url?<img className="merchant-product-cover" src={p.image_url} alt={p.product_name} loading="lazy"/>:(p.game||'A').slice(0,1)}</span>
    <strong className="store-v2-card-title">{p.product_name}<small>{p.game} · {p.duration}</small></strong>
    <span className="store-v2-price"><b>¥{(p.price_cents/100).toFixed(2)}</b><small>/{p.duration}</small></span>
    <span className="store-v2-card-note">{p.purchase_enabled===false?(p.description||'商品已自动上架')+' · '+(p.purchase_note||'授权配置中，暂不可购买'):(p.description||'商家独立商品 · 在线订单服务')}</span>
    <span className="store-v2-card-action">{selected===p.product_id?'当前已选中 ✓':p.purchase_enabled===false?'查看商品信息 →':'选择此商品 →'}</span>
   </button>)}</div>:<div className="store-v2-empty"><span>CATALOG / EMPTY</span><h3>该分类暂时没有商品</h3><p>请选择其他分类，或稍后再来查看。</p></div>}
  </section>
  {products.length===0&&<section className="store-v2-order-card merchant-store-account" id="merchant-account" aria-labelledby="merchant-account-title">
   <div className="store-v2-order-head"><div><span className="store-v2-kicker">ACCOUNT / SECURE ACCESS</span><h2 id="merchant-account-title">用户账号中心</h2><p>账号功能独立于商品目录。无论本店是否上架商品，都可以注册、登录和管理账号。</p></div><span className="store-v2-status success">ACCOUNT ONLINE</span></div>
   <div className="merchant-store-account-body">
    <div className="merchant-store-account-main">
     <span className="store-v2-kicker">AERIFVX BUYER IDENTITY</span>
     <h3>{buyerSession?.access_token?'欢迎回来':'登录后享受完整账号服务'}</h3>
     <p>{buyerSession?.access_token?'当前浏览器已保持登录状态。开发商商城与商家店铺共用同一用户账号，会话会自动同步并在需要时续期。':'注册或登录使用 AeRifvX 统一用户账号。登录、注册、人机验证、恢复码重置密码及持久登录方式与开发商商城保持一致。'}</p>
     {buyerSession?.access_token?<div className="store-v2-signed-in-account"><span className="store-v2-account-avatar">A</span><div className="store-v2-account-identity"><strong>{buyerSession.account?.username||buyerSession.account?.email||'AeRifvX 用户'}</strong><small>{buyerSession.account?.email||(buyerSession.account?.login_mode==='username_password'?'账号密码登录':'已登录用户')}</small></div><a className="store-v2-account-btn primary" href="#/buyer-account" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug))}>账号中心 ↗</a><button type="button" className="store-v2-account-btn secondary" onClick={buyerLogout}>退出登录</button></div>:<div className="store-v2-account-actions">
      <a className="store-v2-account-btn primary" href="#/buyer-account?mode=register" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug))}>注册账号 <span>↗</span></a>
      <a className="store-v2-account-btn secondary" href="#/buyer-account?mode=login" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug))}>账号登录 <span>→</span></a>
      <a className="store-v2-account-btn recovery" href="#/buyer-password-recovery" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/merchant/'+encodeURIComponent(slug))}>忘记密码 / 重置密码 →</a>
     </div>}
    </div>
    <div className="merchant-store-account-features"><div><b>01</b><span>邮箱验证码 / 账号密码注册</span></div><div><b>02</b><span>邮箱或用户账号 + 密码登录</span></div><div><b>03</b><span>人机验证与16位恢复码重置密码</span></div><div><b>04</b><span>跨开发商商城与商家店铺保持登录</span></div></div>
   </div>
  </section>}
  {detailProduct&&<MerchantProductDetailModal product={detailProduct} storeName={store?.store_name} onClose={()=>setDetailProduct(null)} onChoose={()=>{setSelected(detailProduct.product_id);setMessage('');setDetailProduct(null);window.setTimeout(()=>document.getElementById('merchant-checkout')?.scrollIntoView({behavior:'smooth',block:'center'}),80)}}/>}
  {product&&<section className="store-v2-checkout merchant-store-checkout" id="merchant-checkout">
   <span className="merchant-public-money-field" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} style={{left:`${(i*29)%96}%`,animationDelay:`-${(i*11)%15}s`,animationDuration:`${8+(i%6)}s`,'--bill-tilt':`${(i*19)%45-22}deg`}} />)}</span>
   <div className="store-v2-checkout-main">
    <div className="store-v2-checkout-head"><div><span className="store-v2-kicker">02 / ORDER CONFIGURATION</span><h2>订单配置</h2><p>核对商品与联系信息后创建订单。</p></div><span className="store-v2-checkout-step">STEP 02 / 02</span></div>
    <div className="store-v2-checkout-main-content">
     <div key={product.product_id} className="store-v2-selected-line arx-selection-detail">{product.image_url?<img className="merchant-selected-cover" src={product.image_url} alt={product.product_name}/>:<span className="store-v2-selected-icon">◇</span>}<div><small>当前选择商品</small><strong>{product.game} · {product.product_name}</strong><small>{product.description||"商品详情以商家说明为准"}</small>{product.contact&&<small>商家联系方式：{product.contact}</small>}</div><b>¥{(product.price_cents/100).toFixed(2)}</b></div>
     <div className="store-v2-summary-grid"><div><small>商品类别</small><strong>{product.game||'数字商品'}</strong></div><div><small>授权 / 服务周期</small><strong>{product.duration||'以商品说明为准'}</strong></div><div><small>销售店铺</small><strong>{store?.store_name}</strong></div></div>
     <label className="store-v2-label" htmlFor="merchant-order-email">联系邮箱 <small>用于订单查询及交付通知</small></label>
     <input id="merchant-order-email" className="store-v2-input" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="请输入常用邮箱"/>
     <label className="store-v2-label">付款方式</label><div className="store-v2-methods"><button type="button" className={method==='wechat'?'active':''} onClick={()=>setMethod('wechat')}><span>微</span>微信支付</button><button type="button" className={method==='alipay'?'active':''} onClick={()=>setMethod('alipay')}><span>支</span>支付宝</button></div>
     {product.purchase_enabled===false&&<p className="store-note">{product.purchase_note||'该商品正在准备授权适配，暂不可购买。'}</p>}
     <button type="button" className="store-v2-submit" disabled={busy||!email.trim()||product.purchase_enabled===false} onClick={createOrder}><span>确认商品并创建订单</span><b>¥{(product.price_cents/100).toFixed(2)}　→</b></button>
     <small className="store-v2-secure-note">订单由 AeRifvX 服务端创建；付款后提交交易订单号，审核通过后按商品交付规则开放下载。</small>
    </div>
   </div>
   <aside className="store-v2-checkout-aside"><span className="store-v2-kicker">VERIFIED CHECKOUT</span><h3>安全订单流程</h3><p>账号注册、登录与找回密码统一在商城账号中心完成。创建订单时将自动检查登录状态，未登录会引导至账号登录页面。</p><ul><li><b>01</b> 选择商品并配置订单</li><li><b>02</b> 创建订单并完成付款</li><li><b>03</b> 提交支付交易订单号</li><li><b>04</b> 审核通过后获取交付内容</li></ul><a href={'#/merchant/'+encodeURIComponent(slug)+'/downloads'}>查看订单与下载中心 ↗</a></aside>
  </section>}
  {order&&<section className="store-v2-order-card merchant-store-order">
   <div className="store-v2-order-head"><div><span className="store-v2-kicker">03 / ORDER STATUS</span><h2>订单支付与查询</h2><p>订单号：<code>{order.id}</code></p></div><span className={'store-v2-status '+(order.payment_review_status==='pending'?'pending':order.payment_review_status==='approved'?'success':order.payment_review_status==='rejected'?'rejected':'')}>{order.payment_status==='cancelled'?'订单已取消':order.payment_review_status==='pending'?'付款审核中':order.payment_review_status==='rejected'?'付款未通过':order.payment_review_status==='approved'?'审核已通过':'等待付款确认'}</span></div>
   <div className="store-v2-order-meta"><div><small>应付金额</small><strong>¥{(order.amount_cents/100).toFixed(2)}</strong></div><div><small>付款方式</small><strong>{order.payment_method==='wechat'?'微信支付':'支付宝'}</strong></div><div><small>审核状态</small><strong>{order.payment_review_status==='pending'?'审核中':order.payment_review_status==='approved'?'已通过':order.payment_review_status==='rejected'?'未通过':'待提交'}</strong></div><div><small>订单归属</small><strong>{store?.store_name}</strong></div></div>
   <OrderProgress order={order}/>{awaitingPayment(order)&&<div className="merchant-order-payment"><img className="merchant-payment-qr" src={order.payment_qr||qr[order.payment_method]||DEV[order.payment_method]} alt="收款二维码"/><div><p className="store-note">{order.payment_qr_source==='merchant'?'本订单使用商家上传的收款码':'商家未上传该付款方式收款码，当前使用开发商收款码'}</p><button type="button" className="arx-order-qr-open" onClick={()=>{setQuickPaymentMethod(order.payment_method||'wechat');setQuickPaymentOpen(true)}}>居中打开订单收款码 ↗</button></div></div>}
   {order.payment_status==='cancelled'?<div className="store-v2-review rejected">订单已取消，该订单不会进入付款审核或发放授权。</div>:order.payment_review_status==='pending'?<div className="store-v2-review pending">审核中，请耐心等待。</div>:order.payment_review_status==='rejected'?<div className="store-v2-review rejected">被AeRifvX拒绝</div>:order.license?.status==='revoked'?<div className="store-v2-review rejected">被撤销授权，密钥不再展示。</div>:licenseNotStarted?<div className="store-v2-review pending">授权尚未生效；生效时间：{order.license?.starts_at?new Date(order.license.starts_at).toLocaleString():'待确认'}。生效前不会展示密钥或开放下载。</div>:(order.license?.status==='expired'||(order.license?.status==='active'&&Date.parse(order.license.expires_at)<=Date.now()))?<div className="store-v2-review rejected">授权已过期，密钥不再展示。</div>:order.delivery_status==='awaiting_integration'?<div className="store-v2-review pending">付款已核实，AeRifvX 中央授权适配处理中，暂未开放下载。请稍后刷新订单。</div>:order.delivery_status==='awaiting_review'?<div className="store-v2-review pending">付款已核实，商品授权模式待人工确认，暂未开放下载。</div>:order.delivery_status==='merchant_managed'?<div className="store-v2-review success">付款审核通过，保留商家原有授权机制；运行文件已开放下载。</div>:order.license?.status==='active'&&licenseStarted&&Date.parse(order.license.expires_at)>Date.now()&&order.license.license_key?<div className="store-v2-review success">审核通过，授权已发放 <code>{order.license.license_key}</code></div>:order.payment_status==='paid'?<div className="store-v2-review pending">付款已核实，订单交付状态正在同步。请刷新订单查看最新结果。</div>:<div className="store-v2-reference"><label htmlFor="merchant-payment-reference">支付工具订单号</label><input id="merchant-payment-reference" value={reference} onChange={e=>setReference(e.target.value)} placeholder="输入微信 / 支付宝交易订单号"/><button disabled={busy||!reference.trim()} onClick={submitReference}>确认付款并提交审核</button><small>请以支付工具账单中的真实交易订单号为准。</small></div>}
   <div className="store-v2-order-actions">{order.payment_status==='pending'&&order.payment_review_status==='not_submitted'&&<button disabled={busy} onClick={cancelOrder}>取消订单</button>}<button disabled={busy} onClick={refresh}>查询订单状态 / 刷新文件链接</button>{order.payment_status==='paid'&&order.payment_review_status==='approved'&&['delivered','merchant_managed'].includes(order.delivery_status)&&licenseDownloadAllowed&&<button className="primary" disabled={busy} onClick={openDownloads}>前往下载 ↗</button>}</div>
   {order.payment_status==='paid'&&order.payment_review_status==='approved'&&['delivered','merchant_managed'].includes(order.delivery_status)&&licenseDownloadAllowed&&<div className="store-v2-files"><button onClick={()=>setFilesOpen(v=>!v)}>{filesOpen?'收起项目文件详情':'查看项目文件详情'}</button>{filesOpen&&order.files?.length?order.files.map(file=><a key={file.id} href={file.download_url} target="_blank" rel="noreferrer"><span>{file.file_name}</span><small>{(file.file_size/1024/1024).toFixed(2)} MB</small></a>):filesOpen?<p className="store-note">该商品暂未配置可下载项目文件。</p>:null}</div>}
  </section>}
  {message&&<div className="store-v2-toast" role="status">{message}</div>}
  {quickPaymentOpen&&awaitingPayment(order)&&<QuickPaymentModal locked qr={{...(qr||DEV),...(order?.payment_qr?{[order.payment_method||quickPaymentMethod]:order.payment_qr}:{})}} method={quickPaymentMethod} onMethodChange={setQuickPaymentMethod} amount={order?'¥'+(order.amount_cents/100).toFixed(2):product?'¥'+(product.price_cents/100).toFixed(2):undefined} title={order?'订单收款码':'店铺收款码'} description={order?`订单 ${order.id} · ${order.selected_game||store?.store_name||'商家商品'}。请按订单金额付款，并提交真实交易单号等待审核。`:`当前店铺：${store?.store_name||'商家独立商城'}。请先创建订单并核对订单金额，再扫码付款；付款后请在订单区域提交真实交易单号。此入口用于快速查看本店收款码，不会自动创建订单或确认到账。`} onClose={()=>setQuickPaymentOpen(false)}/>}
  <footer className="store-v2-footer"><span>AeRifvX / MERCHANT STORE</span><p>独立商家平台 · AeRifvX 提供基础授权、订单审核与安全交付服务</p><a href="#/merchant-admin">商家入口 ↗</a></footer>
 </main>
}


function MerchantProductDetailModal({product,storeName,onClose,onChoose}){
 const panel=useDialogFocus(true,onClose)
 useEffect(()=>{
  const previous=document.body.style.overflow;
  document.body.style.overflow='hidden';

  return()=>{document.body.style.overflow=previous};
 },[]);
 return createPortal(<div className="store-v2-modal-backdrop merchant-product-detail-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose?.()}}>
  <section ref={panel} tabIndex={-1} className="store-v2-payment-modal merchant-product-detail-modal" role="dialog" aria-modal="true" aria-labelledby="merchant-product-detail-title" onMouseDown={e=>e.stopPropagation()}>
   <button type="button" className="store-v2-modal-close" onClick={onClose} aria-label="关闭商品详情">×</button>
   <span className="store-v2-kicker">AERIFVX / PRODUCT DETAILS</span>
   <h2 id="merchant-product-detail-title">商品详情</h2>
   <p>{storeName||'商家独立店铺'} · 商品信息与图片展示</p>
   {product.image_url?<div className="merchant-product-detail-image"><img src={product.image_url} alt={product.product_name+' 商品图片'}/></div>:<div className="merchant-product-detail-no-image"><span>◇</span><b>商家暂未提供商品图片</b></div>}
   <div className="merchant-product-detail-heading"><div><small>{product.game||'数字商品'} · {product.duration||'服务周期以说明为准'}</small><h3>{product.product_name}</h3></div><strong>¥{(product.price_cents/100).toFixed(2)}</strong></div>
   <div className="merchant-product-detail-copy"><span>商品介绍</span><p>{product.description||'商家暂未填写详细介绍。'}</p></div>
   <div className="merchant-product-detail-contact"><span>商家联系方式</span><strong>{product.contact||'请通过店铺客服渠道联系商家'}</strong></div>
   {product.purchase_enabled===false&&<div className="store-v2-qr-unavailable merchant-product-detail-status"><strong>商品暂不可购买</strong><span>{product.purchase_note||'该商品正在准备中，请稍后再来。'}</span></div>}
   <button type="button" className="merchant-product-detail-choose" disabled={product.purchase_enabled===false} onClick={onChoose}>{product.purchase_enabled===false?'暂不可购买':'选择此商品并配置订单　→'}</button>
   <div className="store-v2-modal-actions"><button type="button" onClick={onClose}>关闭商品详情</button></div>
  </section>
 </div>,document.body)
}
