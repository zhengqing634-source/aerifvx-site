import React,{useEffect,useMemo,useState} from 'react'
import {useParams} from 'react-router-dom'
import useSEO from '../hooks/useSEO'
import '../styles/store.css'
const URL='https://pgcveuohlpvygipzbqio.supabase.co',KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const DEV={wechat:'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/wechat-qr.png',alipay:'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg'}
export default function MerchantStorefront(){
 const {slug}=useParams()
 const [store,setStore]=useState(null),[products,setProducts]=useState([]),[qr,setQr]=useState(DEV),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState(''),[email,setEmail]=useState(''),[method,setMethod]=useState('wechat'),[order,setOrder]=useState(()=>{try{return JSON.parse(localStorage.getItem('aerifvx_merchant_order_'+slug)||'null')}catch{return null}}),[reference,setReference]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[filesOpen,setFilesOpen]=useState(false)
 const product=useMemo(()=>products.find(p=>p.product_id===selected)||products[0]||null,[products,selected])
 useSEO({title:store?.store_name||'商家独立商城',description:store?.description||'商家独立商品平台'})
 async function api(payload){const r=await fetch(URL+'/functions/v1/merchant-portal',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(payload)}),d=await r.json();if(!r.ok)throw Error(d.error||'店铺暂不可用');return d}
 async function load(){setLoading(true);setError('');try{const d=await api({action:'public_storefront',slug});setStore(d.merchant);setProducts(d.products||[]);setQr(d.payment_qr||DEV);if(!selected&&d.products?.length)setSelected(d.products[0].product_id)}catch(e){setError(e.message)}finally{setLoading(false)}}
 useEffect(()=>{load()},[slug])
 async function createOrder(){if(!product)return;if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return setMessage('请填写有效联系邮箱');setBusy(true);setMessage('');try{const r=await fetch(URL+'/functions/v1/merchant-storefront',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'create_order',slug,product_id:product.product_id,email:email.trim(),payment_method:method})}),d=await r.json();if(!r.ok)throw Error(d.error||'订单创建失败');const next={id:d.order_id,guest_token:d.guest_token,email:email.trim(),product_id:product.product_id,selected_game:product.game,payment_method:method,amount_cents:d.amount_cents,payment_review_status:'not_submitted',payment_status:'pending',payment_qr:d.payment_qr,payment_qr_source:d.payment_qr_source,merchant_store_name:d.merchant.store_name,merchant_store_slug:slug};localStorage.setItem('aerifvx_merchant_order_'+slug,JSON.stringify(next));localStorage.setItem('aerifvx_guest_store_order',JSON.stringify(next));setOrder(next);setReference('');setMessage('订单已创建，请扫码付款并提交支付订单号。')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 async function submitReference(){if(!reference.trim())return;setBusy(true);try{const r=await fetch(URL+'/functions/v1/merchant-storefront',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'submit_payment_reference',order_id:order.id,guest_token:order.guest_token,payment_reference:reference.trim()})}),d=await r.json();if(!r.ok)throw Error(d.error||'提交失败');const next={...order,payment_reference:reference.trim(),payment_review_status:'pending'};localStorage.setItem('aerifvx_merchant_order_'+slug,JSON.stringify(next));setOrder(next);setMessage('支付订单号已提交，正在等待平台管理员审核。')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 function openDownloads(){window.location.hash='#/game-store-downloads'}
 async function refresh(){if(!order?.id)return;setBusy(true);try{const r=await fetch(URL+'/functions/v1/merchant-storefront',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'lookup',order_id:order.id,guest_token:order.guest_token})}),d=await r.json();if(!r.ok)throw Error(d.error||'查询失败');const next={...order,...d.order,license:d.license||null,files:d.files||[],payment_qr:d.payment_qr,payment_qr_source:d.payment_qr_source};localStorage.setItem('aerifvx_merchant_order_'+slug,JSON.stringify(next));localStorage.setItem('aerifvx_guest_store_order',JSON.stringify(next));setOrder(next);setMessage(next.license?.status==='revoked'?'被撤销授权':next.payment_review_status==='pending'?'审核中，请耐心等待':next.payment_review_status==='rejected'?'被AeRifvX拒绝':next.license?'审核通过，授权已发放':'订单状态已更新')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 useEffect(()=>{if(!order?.id||order.payment_review_status!=='pending')return;const t=setInterval(refresh,8000);return()=>clearInterval(t)},[order?.id,order?.payment_review_status])
 if(loading)return <main className="merchant-public"><div className="merchant-public-inner"><p>正在载入商家平台…</p></div></main>
 if(error)return <main className="merchant-public"><div className="merchant-public-inner"><h1>{error.includes("商家服务器维护欠费")?"商家服务器维护欠费，已被开发商暂停服务":"店铺暂不可访问"}</h1><p>{error}</p>{!error.includes("商家服务器维护欠费")&&<p>无权限或店铺尚未开通。</p>}</div></main>
 return <main className="merchant-public"><div className="merchant-public-inner">
  <header className="merchant-public-head"><span>AERIFVX MERCHANT STORE</span><h1>{store?.store_name}</h1><p>{store?.description||'欢迎访问本商家独立商品平台。'}</p></header>
  <section className="merchant-public-section"><div className="merchant-public-title"><span>01 / PRODUCTS</span><h2>本店商品</h2><p>此页面仅展示当前商家的商品与价格。</p></div>
   {products.length?<div className="merchant-public-grid">{products.map(p=><button key={p.product_id} className={'merchant-public-product'+(selected===p.product_id?' selected':'')} onClick={()=>setSelected(p.product_id)}><small>{p.game}</small><strong>{p.product_name}</strong><span>¥{(p.price_cents/100).toFixed(2)}</span><em>{p.duration}</em></button>)}</div>:<p className="store-note">商家暂未上架商品。</p>}
  </section>
  {product&&<section className="merchant-public-checkout"><div><span className="index-no">— CHECKOUT</span><h2>创建购买订单</h2><p>{product.game} · {product.product_name} · ¥{(product.price_cents/100).toFixed(2)}</p>
   <label className="store-label">联系邮箱</label><input className="store-input" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="用于订单查询"/>
   <label className="store-label">付款方式</label><div className="game-options"><button className={method==='wechat'?'active':''} onClick={()=>setMethod('wechat')}>微信支付</button><button className={method==='alipay'?'active':''} onClick={()=>setMethod('alipay')}>支付宝</button></div>
   <button className="btn btn--primary store-buy" disabled={busy||!email.trim()} onClick={createOrder}>确认商品并创建订单</button>
  </div></section>}
  {order&&<section className="merchant-public-checkout"><h2>订单支付与查询</h2><p>订单号：<code>{order.id}</code></p><p>应付金额：<strong>¥{(order.amount_cents/100).toFixed(2)}</strong></p><img className="merchant-payment-qr" src={order.payment_qr||qr[order.payment_method]||DEV[order.payment_method]} alt="收款二维码"/><p className="store-note">{order.payment_qr_source==='merchant'?'本订单使用商家上传的收款码':'商家未上传该付款方式收款码，当前使用开发商收款码'}</p>
   {order.payment_review_status==='pending'?<strong>审核中，请耐心等待。</strong>:order.payment_review_status==='rejected'?<strong>被AeRifvX拒绝</strong>:order.license?.status==='revoked'?<strong>被撤销授权</strong>:order.license?<><strong>审核通过，授权已发放</strong><p>授权密钥：<code>{order.license.license_key}</code></p></>:<><label className="store-label">支付工具订单号</label><input className="store-input" value={reference} onChange={e=>setReference(e.target.value)} placeholder="输入微信 / 支付宝交易订单号"/><button className="btn btn--primary" disabled={busy||!reference.trim()} onClick={submitReference}>确认付款并提交审核</button></>}
   <button className="btn btn--ghost" disabled={busy} onClick={refresh}>查询订单状态 / 刷新文件链接</button>
   {order.payment_status==='paid'&&order.payment_review_status==='approved'&&<div className="merchant-order-files" id="merchant-store-downloads">
     <button className="btn btn--primary" disabled={busy} onClick={openDownloads}>前往下载 ↓</button>
    <button className="btn btn--primary" disabled={busy} onClick={()=>setFilesOpen(v=>!v)}>{filesOpen?'收起项目文件详情':'查看项目文件详情'}</button>
    {filesOpen&&<div className="merchant-file-detail"><h3>订单项目文件</h3><p className="store-note">以下文件仅对已完成付款审核的订单开放。下载链接为限时链接，过期后点击上方按钮刷新。</p>
     {order.files?.length?order.files.map(file=><article className="merchant-download-file" key={file.id}><div><strong>{file.file_name}</strong><small>{(file.file_size/1024/1024).toFixed(2)} MB · {file.description||'项目文件'}</small></div><a className="btn btn--primary" href={file.download_url} target="_blank" rel="noreferrer">下载文件 ↗</a></article>):<p className="store-note">该商品暂未配置可下载项目文件。</p>}
    </div>}
   </div>}
  </section>}
  {message&&<div className="store-message" role="status">{message}</div>}
  <footer className="merchant-public-footer">独立商家平台 · AeRifvX 提供基础授权与订单审核服务</footer>
 </div></main>
}