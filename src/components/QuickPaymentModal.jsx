import useDialogFocus from '../hooks/useDialogFocus'
import React,{useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'

export default function QuickPaymentModal({
 locked=false,open=true,onClose,qr={},method='wechat',onMethodChange,amount,title='快捷缴费',
 description='请选择支付方式，使用对应收款码完成付款。',reference='',onReferenceChange,
 onSubmit,submitting=false,message='',submitLabel='提交付款审核',children
}){
 const [closing,setClosing]=useState(false)
 const closingRef=useRef(false)
 const timerRef=useRef(null)
 const close=()=>{
  if(closingRef.current)return
  closingRef.current=true
  setClosing(true)
  timerRef.current=window.setTimeout(()=>onClose?.(),window.matchMedia("(prefers-reduced-motion: reduce)").matches?0:540)
 }
 const panel=useDialogFocus(open,close)
 useEffect(()=>{
  if(!open)return
  const previous=document.body.style.overflow
  document.body.style.overflow='hidden'
  closingRef.current=false
  setClosing(false)
  return()=>{
   document.body.style.overflow=previous
   if(timerRef.current)window.clearTimeout(timerRef.current)
  }
 },[open])
 if(!open)return null
 const image=qr?.[method]||''
 return createPortal(<div className={'store-v2-modal-backdrop arx-quick-payment-backdrop'+(closing?' closing':'')} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
  <section ref={panel} tabIndex={-1} className={'store-v2-payment-modal arx-quick-payment-card'+(closing?' is-closing':'')} role="dialog" aria-modal="true" aria-labelledby="arx-quick-payment-title" onMouseDown={e=>e.stopPropagation()}>
   <button type="button" className="store-v2-modal-close" onClick={close} aria-label="关闭快捷缴费窗口">×</button>
   <span className="store-v2-kicker">AERIFVX / SECURE PAYMENT</span>
   <h2 id="arx-quick-payment-title">{title}</h2>
   <p>{description}</p>
   {amount!==undefined&&amount!==null&&<div className="store-v2-payment-amount">{typeof amount==='number'?'¥'+amount.toFixed(2):amount}</div>}
   <div className="arx-quick-payment-methods" role="group" aria-label="选择付款方式">
    <button type="button" disabled={locked||submitting} className={method==='wechat'?'active':''} aria-pressed={method==='wechat'} onClick={()=>onMethodChange?.('wechat')}>微信支付</button>
    <button type="button" disabled={locked||submitting} className={method==='alipay'?'active':''} aria-pressed={method==='alipay'} onClick={()=>onMethodChange?.('alipay')}>支付宝</button>
   </div>
   {image?<div className="store-v2-qr arx-quick-payment-qr"><img key={method} src={image} alt={method==='wechat'?'微信收款码':'支付宝收款码'}/></div>:<div className="store-v2-qr-unavailable"><strong>收款码暂不可用</strong><span>当前付款方式未配置有效收款码，请联系平台。</span></div>}
   {image&&<a className="store-v2-qr-save arx-quick-payment-save" href={image} target="_blank" rel="noreferrer">打开收款码原图 / 保存 ↓</a>}
   {onSubmit&&<div className="arx-quick-payment-submit" aria-busy={submitting}><span role="status">{submitting?"正在发送凭证，请勿重复提交":""}</span>
    <label htmlFor="arx-quick-payment-reference">支付工具交易订单号</label>
    <input disabled={submitting} id="arx-quick-payment-reference" value={reference} onChange={e=>onReferenceChange?.(e.target.value)} maxLength={100} placeholder="填写微信 / 支付宝账单中的交易单号"/>
    <button type="button" disabled={submitting||reference.trim().length<4||!image} onClick={onSubmit}>{submitting?'正在提交…':submitLabel}</button>
    <small>提交后进入人工核验；扫码付款不代表平台已确认到账。</small>
   </div>}
   {message&&<div className="store-message arx-quick-payment-message" role="status">{message}</div>}
   {children}
   <div className="store-v2-modal-actions"><button type="button" onClick={close}>取消 / 关闭</button></div>
  </section>
 </div>,document.body)
}
