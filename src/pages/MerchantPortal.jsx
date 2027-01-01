import ProductPicker, { RuntimePicker, UploadFeedback } from '../components/ProductPicker'
import { activeFiles, putProjectFile, runFileBatch, uploadMime, validateBatch } from '../services/projectFiles'
import {processGroups} from '../services/adminReview'
import {storeOrigin as PUBLIC_STORE_ORIGIN} from '../services/storeOrigin'
import React,{useEffect,useRef,useState} from 'react'
import useSEO from '../hooks/useSEO'
import PageHead from '../components/PageHead'
import StoreThemeToggle from '../components/StoreThemeToggle'
import LoadingIndicator from '../components/LoadingIndicator'
import TurnstileCaptcha from '../components/TurnstileCaptcha'
import QuickPaymentModal from '../components/QuickPaymentModal'
import '../styles/store.css'
import {getAccountDeviceInfo} from '../services/accountDevice'
import { fetchWithTimeout, fetchJsonWithTimeout } from '../services/network'
const URL='https://pgcveuohlpvygipzbqio.supabase.co',KEY='sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG',SK='aerifvx_merchant_session',DOMAIN='merchant.aerifvx.com'
const merchantStoreUrl=slug=>PUBLIC_STORE_ORIGIN+'/#/merchant/'+encodeURIComponent(slug)
const formatMaintenanceDuration=seconds=>{const value=Math.max(0,Math.ceil(Number(seconds)||0));const days=Math.floor(value/86400),hours=Math.floor(value%86400/3600),minutes=Math.floor(value%3600/60),secs=value%60;return days>0?`${days}天 ${String(hours).padStart(2,'0')}小时 ${String(minutes).padStart(2,'0')}分 ${String(secs).padStart(2,'0')}秒`:`${hours}小时 ${String(minutes).padStart(2,'0')}分 ${String(secs).padStart(2,'0')}秒`}
const maintenanceRemainingSeconds=(credits,source,now,fetchedAt)=>{const grants=Array.isArray(credits?.grants)?credits.grants:[];const relevant=source==='total'?grants:grants.filter(g=>g.source===source);if(grants.length){const remainingMs=relevant.reduce((sum,g)=>{const start=new Date(g.starts_at||0).getTime(),end=new Date(g.expires_at||0).getTime();if(!Number.isFinite(end)||end<=0)return sum;return sum+Math.max(0,end-Math.max(now,Number.isFinite(start)?start:now))},0);return Math.max(0,Math.ceil(remainingMs/1000))}const raw=Number(credits?.[source==='total'?'total_seconds':source+'_seconds']||0);return Math.max(0,Math.ceil(raw-Math.max(0,now-fetchedAt)/1000))}
const maintenanceUsedSeconds=(credits,now)=>{
 const grants=Array.isArray(credits?.grants)?credits.grants:[]
 return Math.max(0,Math.floor(grants.reduce((sum,g)=>{
  const start=new Date(g.starts_at||0).getTime(),end=new Date(g.expires_at||0).getTime()
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return sum
  const granted=Math.max(0,Number(g.granted_seconds)||Math.floor((end-start)/1000))
  const elapsed=Math.max(0,Math.min(end,now)-start)/1000
  return sum+Math.min(granted,elapsed)
 },0)))
}
function MaintenanceCreditSummary({credits,fetchedAt}){
 const [now,setNow]=useState(()=>Date.now())
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);const sync=()=>setNow(Date.now())
 document.addEventListener('visibilitychange',sync)
 window.addEventListener('pageshow',sync)
 return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',sync);window.removeEventListener('pageshow',sync)}},[])
 const allGrants=Array.isArray(credits?.grants)?credits.grants:[]
  const capacitySeconds=allGrants.reduce((sum,g)=>{
   const granted=Math.max(0,Number(g.granted_seconds)||0)
   if(granted)return sum+granted
   const start=new Date(g.starts_at||0).getTime(),end=new Date(g.expires_at||0).getTime()
   return sum+(Number.isFinite(start)&&Number.isFinite(end)&&end>start?(end-start)/1000:0)
  },0)
 const usedSeconds=maintenanceUsedSeconds(credits,now)
 const minuteSeconds=usedSeconds%60
 const items=[
  {key:'self_purchase',label:'自主购买剩余',tone:'purchase'},
  {key:'developer_gift',label:'开发商赠送剩余',tone:'gift'},
  {key:'legacy',label:'历史维护额度（已使用）',tone:'legacy'}
 ].map(item=>{
  const seconds=item.key==='legacy'?usedSeconds:maintenanceRemainingSeconds(credits,item.key,now,fetchedAt)
  return {...item,seconds,capacitySeconds}
 })
 // Purchase and gift bars show their share of all remaining quota; historical usage grows against all granted quota.
 const totalSeconds=Math.max(items.filter(item=>item.key!=='legacy').reduce((sum,item)=>sum+item.seconds,0),maintenanceRemainingSeconds(credits,'total',now,fetchedAt))
 return <div className="maintenance-credit-summary">
  <div className="maintenance-credit-total"><span>当前剩余维护额度</span><strong>{formatMaintenanceDuration(totalSeconds)}</strong></div>
  {capacitySeconds>0&&<div className="maintenance-credit-row">
   <div className="maintenance-credit-label"><span>累计用时 · 当前分钟</span><strong>{minuteSeconds} / 60 秒</strong></div>
   <div className="maintenance-credit-track" role="progressbar" aria-label="累计用时的秒数，每满一分钟归零" aria-valuemin={0} aria-valuemax={60} aria-valuenow={minuteSeconds}>
    <i key={Math.floor(usedSeconds/60)} className="maintenance-credit-fill purchase" style={{'--maintenance-credit-percent':minuteSeconds/60*100+'%'}}/>
   </div>
  </div>}
  {items.map(item=>{
   const denominator=item.key==='legacy'?item.capacitySeconds:totalSeconds
   const percent=denominator>0?Math.max(0,Math.min(100,item.seconds/denominator*100)):0
   return <div className="maintenance-credit-row" key={item.key}>
    <div className="maintenance-credit-label"><span>{item.label}</span><strong>{formatMaintenanceDuration(item.seconds)} <small>{percent.toFixed(3)}%</small></strong></div>
    <div className="maintenance-credit-track" data-live-second={Math.floor(now/1000)%2} role="progressbar" aria-label={item.key==='legacy'?'全部维护额度累计已使用比例':item.label+'占当前剩余维护额度'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(percent.toFixed(4))}><i className={'maintenance-credit-fill '+item.tone} style={{...(item.key==='legacy'&&percent>0?{minWidth:'2px',background:'#9574cf'}:{}),'--maintenance-credit-percent':percent+'%'}}><b className="maintenance-credit-live-edge" aria-hidden="true"/></i></div>
   </div>
  })}
 </div>
}
const DEV={wechat:'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/wechat-qr.png',alipay:'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg'}
export default function MerchantPortal(){
 useSEO({title:'商家入驻中心',description:'AeRifvX商家注册、登录、商品配置、收款码与店铺管理中心。'})
 const [captchaToken,setCaptchaToken]=useState(''),[captchaAttempt,setCaptchaAttempt]=useState(0),[failedAttempts,setFailedAttempts]=useState(0),[lockedUntil,setLockedUntil]=useState(0),[mode,setMode]=useState('register'),[method,setMethod]=useState('email'),[email,setEmail]=useState(''),[otp,setOtp]=useState(''),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[storeName,setStoreName]=useState(''),[contact,setContact]=useState(''),[description,setDescription]=useState(''),[otpSent,setOtpSent]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const merchantRefreshPromiseRef=useRef(null)
 const [merchantConnecting,setMerchantConnecting]=useState(()=>{try{return Boolean(JSON.parse(localStorage.getItem(SK)||'null')?.access_token)}catch{return false}})
 const [maintenanceFetchedAt,setMaintenanceFetchedAt]=useState(()=>Date.now())
 const [maintenanceRefreshing,setMaintenanceRefreshing]=useState(false)
 function applyMaintenanceSnapshot(value){setMaintenance(value||null);setMaintenanceFetchedAt(Date.now())}
 const [session,setSession]=useState(()=>{try{return JSON.parse(localStorage.getItem(SK)||'null')}catch{return null}}),[merchant,setMerchant]=useState(null),[catalog,setCatalog]=useState([]),[offers,setOffers]=useState([]),[customProducts,setCustomProducts]=useState([]),[productFiles,setProductFiles]=useState([]),[orders,setOrders]=useState([]),[prices,setPrices]=useState({}),[uploading,setUploading]=useState(''),[fileUploading,setFileUploading]=useState(''),[customGame,setCustomGame]=useState(''),[customName,setCustomName]=useState(''),[customDescription,setCustomDescription]=useState(''),[customContact,setCustomContact]=useState(''),[customImage,setCustomImage]=useState(null),[customImagePreview,setCustomImagePreview]=useState(''),[customDuration,setCustomDuration]=useState('数字商品'),[customPrice,setCustomPrice]=useState(''),[customFile,setCustomFile]=useState(null),[customSourceFile,setCustomSourceFile]=useState(null),[registrationPopup,setRegistrationPopup]=useState(null),[popupCountdown,setPopupCountdown]=useState(10),[customPublishPopup,setCustomPublishPopup]=useState(null),[maintenance,setMaintenance]=useState(null),[maintenanceHours,setMaintenanceHours]=useState(24),[maintenancePaymentOpen,setMaintenancePaymentOpen]=useState(false),[maintenancePaymentMethod,setMaintenancePaymentMethod]=useState('wechat'),[maintenancePaymentReference,setMaintenancePaymentReference]=useState(''),[maintenancePaymentBusy,setMaintenancePaymentBusy]=useState(false),[maintenancePaymentMessage,setMaintenancePaymentMessage]=useState(''),[recoveryNewPassword,setRecoveryNewPassword]=useState(''),[resetCodeModal,setResetCodeModal]=useState(null)
 useEffect(()=>{if(!customImage){setCustomImagePreview('');return}const preview=globalThis.URL.createObjectURL(customImage);setCustomImagePreview(preview);return()=>globalThis.URL.revokeObjectURL(preview)},[customImage])
 useEffect(()=>{if(!customPublishPopup)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';const closeOnEscape=e=>{if(e.key==='Escape')setCustomPublishPopup(null)};window.addEventListener('keydown',closeOnEscape);return()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',closeOnEscape)}},[customPublishPopup])
 async function auth(path,payload){const body={...payload};if(path==='otp'||path==='recover'){const r=await fetchWithTimeout(URL+'/functions/v1/merchant-auth',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({action:path,email:body.email,create_user:body.create_user,captcha_proof:body.captcha_proof})}),d=await r.json();if(!r.ok)throw Error(d.error||'身份验证失败');return d}const r=await fetchWithTimeout(URL+'/auth/v1/'+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)}),d=await r.json();if(!r.ok)throw Error(d.msg||d.message||d.error_description||d.error||'身份验证失败');return d}
 const [fileProductIds,setFileProductIds]=useState([])
 const [runtimeFiles,setRuntimeFiles]=useState([])
 const [fileFeedback,setFileFeedback]=useState({message:'',failures:[]})
 const fileChoices=[...catalog.filter(item=>item.active!==false&&offers.some(offer=>offer.product_id===item.product_id&&offer.active)),...customProducts.filter(p=>p.active)]
 const selectedFilesFor=fileProductIds.filter(id=>fileChoices.some(item=>item.product_id===id))
 const productNames=new Map([...catalog,...customProducts].map(p=>[p.product_id,p.game+' · '+p.product_name]))
 async function refreshMerchantSession(activeSession){
  if(!activeSession?.refresh_token)throw Error('商家登录凭据缺少续期令牌，请重新登录。')
  const readStored=()=>{try{return JSON.parse(localStorage.getItem(SK)||'null')}catch{return null}}
  const stored=readStored()
  if(stored?.access_token&&stored.refresh_token&&stored.refresh_token!==activeSession.refresh_token){setSession(stored);window.dispatchEvent(new Event('aerifvx-merchant-session'));return stored}
  if(merchantRefreshPromiseRef.current)return merchantRefreshPromiseRef.current
  merchantRefreshPromiseRef.current=(async()=>{
   const response=await fetchWithTimeout(URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:activeSession.refresh_token})})
   const data=await response.json().catch(()=>({}))
   if(!response.ok||!data.access_token||!data.refresh_token){
    const latest=readStored()
    if(latest?.access_token&&latest.refresh_token&&latest.refresh_token!==activeSession.refresh_token)return latest
    throw Error('商家登录状态暂时无法续期，请检查网络后重试；系统不会自动退出账号。')
   }
   if(activeSession.user?.id&&data.user?.id&&activeSession.user.id!==data.user.id)throw Error('商家会话身份校验失败，请重新登录。')
   const latest=readStored()
   if(!latest?.access_token||!latest.refresh_token)return null
   if(latest.refresh_token!==activeSession.refresh_token)return latest
   const next={...activeSession,...data,merchant_slug:activeSession.merchant_slug||latest.merchant_slug}
   localStorage.setItem(SK,JSON.stringify(next));setSession(next);window.dispatchEvent(new Event('aerifvx-merchant-session'))
   return next
  })()
  const active=merchantRefreshPromiseRef.current
  try{return await active}finally{if(merchantRefreshPromiseRef.current===active)merchantRefreshPromiseRef.current=null}
 }
 async function portal(payload,s=session){
  const send=active=>fetchWithTimeout(URL+'/functions/v1/merchant-portal',{method:'POST',headers:{apikey:KEY,...(active?.access_token?{Authorization:'Bearer '+active.access_token}:{}),'Content-Type':'application/json'},body:JSON.stringify(payload)})
  let current=s
  let r=await send(current)
  if(r.status===401&&current?.refresh_token){current=await refreshMerchantSession(current);if(!current?.access_token)throw Error('商家会话已退出，请重新登录。');r=await send(current)}
  const d=await r.json().catch(()=>({}))
  if(!r.ok){if(r.status===401)throw Error('商家身份验证失败，请检查网络后重新登录。');throw Error(d.error||'商家服务暂时不可用')}
  return d
 }
 async function profile(s,bindDevice=false){
  // Fetch independent dashboard sections concurrently; a single slow module
  // must not hold the merchant profile behind several serial network trips.
  const results=await Promise.allSettled([
   portal({action:'profile',...(bindDevice?getAccountDeviceInfo():{})},s),
   portal({action:'maintenance_status'},s),
   portal({action:'merchant_catalog'},s),
   portal({action:'merchant_orders'},s),
   portal({action:'merchant_files'},s)
  ])
  const [profileResult,maintenanceResult,catResult,orderResult,fileResult]=results
  if(profileResult.status==='rejected')throw profileResult.reason
  const merchantData=profileResult.value.merchant
  if(!merchantData?.id)throw Error('商家资料不存在，请重新登录或重新提交入驻申请。')
  setMerchant(merchantData)
  setStoreName(merchantData.store_name||'')
  setContact(merchantData.contact||'')
  setDescription(merchantData.description||'')
  if(maintenanceResult.status==='fulfilled')applyMaintenanceSnapshot(maintenanceResult.value.maintenance||null)
  else applyMaintenanceSnapshot(null)
  let latestSession=s
  try{const storedSession=JSON.parse(localStorage.getItem(SK)||'null');if(storedSession?.access_token&&storedSession?.refresh_token)latestSession=storedSession}catch{}
  const next={...latestSession,merchant_slug:merchantData.slug}
  localStorage.setItem(SK,JSON.stringify(next))
  setSession(next)
  window.dispatchEvent(new Event('aerifvx-merchant-session'))
  if(catResult.status==='fulfilled'){
   const cat=catResult.value
   setCatalog(cat.catalog||[])
   setOffers(cat.products||[])
   setCustomProducts(cat.custom_products||[])
   setPrices(Object.fromEntries((cat.products||[]).map(x=>[x.product_id,(x.merchant_price_cents/100).toFixed(2)])))
  }else{
   setCatalog([]);setOffers([]);setCustomProducts([])
   setNotice('商家账号已验证，但商品管理模块暂不可用：'+(catResult.reason?.message||'请稍后刷新。'))
  }
  if(orderResult.status==='fulfilled')setOrders(orderResult.value.orders||[])
  else{setOrders([]);setNotice('商家账号已验证；订单模块暂不可用：'+(orderResult.reason?.message||'请稍后刷新。'))}
  if(fileResult.status==='fulfilled')setProductFiles(activeFiles(fileResult.value.files))
  else{setProductFiles([]);setNotice('商家账号已验证；文件管理模块暂不可用：'+(fileResult.reason?.message||'请稍后刷新。'))}
  return merchantData
 }
 async function refreshMaintenanceStatus(){
  if(maintenanceRefreshing)return
  setMaintenanceRefreshing(true)
  try{const latest=await portal({action:'maintenance_status'});applyMaintenanceSnapshot(latest.maintenance||null);setNotice('维护费状态已刷新')}
  catch(error){setNotice(error.message||'刷新维护费状态失败')}
  finally{setMaintenanceRefreshing(false)}
 }
 async function submitMaintenancePayment(){
  if(!/^[A-Za-z0-9-]{4,100}$/.test(maintenancePaymentReference.trim())){setMaintenancePaymentMessage('请输入支付工具账单中的真实交易订单号（4–100位字母、数字或连字符）。');return}
  setMaintenancePaymentBusy(true);setMaintenancePaymentMessage('')
  try{
   const d=await portal({action:'submit_maintenance_payment',requested_hours:maintenanceHours,payment_method:maintenancePaymentMethod,payment_reference:maintenancePaymentReference.trim()})
   setMaintenancePaymentReference('')
   setMaintenancePaymentMessage(d.message||'维护费申请已提交，等待开发商核验到账。')
   const latest=await portal({action:'maintenance_status'})
   applyMaintenanceSnapshot(latest.maintenance||null)
  }catch(e){setMaintenancePaymentMessage(e.message||'维护费申请提交失败')}
  finally{setMaintenancePaymentBusy(false)}
 }
 async function archiveAllPendingOrders(){
  const ids=orders.filter(o=>o.payment_status==='pending'&&o.payment_review_status==='not_submitted').map(o=>o.id)
  if(!ids.length){setNotice('当前没有未提交审核的订单');return}
  if(!window.confirm('确定归档本店 '+ids.length+' 条未提交审核的订单？已提交审核的订单将保留。'))return
  setBusy(true);setNotice('')
  try{
   const count=await processGroups(ids.map(id=>({id})),100,
    group=>portal({action:'merchant_archive_all_pending_orders',order_ids:group.map(o=>o.id)}),
    archived=>setOrders(rows=>rows.filter(o=>!archived.has(o.id))),'archived_ids')
   setNotice('已归档 '+count+' 条本店未提交审核订单。')
  }
  catch(e){setNotice(e.message||'批量清理失败')}
  finally{setBusy(false)}
 }
 async function sendOtp(){if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return setNotice('请填写有效邮箱地址');if(!captchaToken)return setNotice('请先完成下方人机验证');setBusy(true);setNotice('');try{await auth('otp',{email:email.trim().toLowerCase(),create_user:mode==='register',captcha_proof:captchaToken});setOtpSent(true);setNotice('验证码已发送，请检查邮箱（包括垃圾邮件）')}catch(e){setNotice(e.message)}finally{setCaptchaToken('');setCaptchaAttempt(v=>v+1);setBusy(false)}}
 async function verifyOtp(){if(!/^\d{6}$/.test(otp.trim()))return setNotice('请输入6位验证码');setBusy(true);setNotice('');try{const s=await auth('verify',{email:email.trim().toLowerCase(),token:otp.trim(),type:'email'});if(!s.access_token)throw Error('验证未返回登录凭证');setMerchantConnecting(true);if(mode==='register'){await portal({action:'complete_email_registration',store_name:storeName,contact,description,...getAccountDeviceInfo()},s);const createdMerchant=await profile(s);setRegistrationPopup({slug:createdMerchant.slug,url:merchantStoreUrl(createdMerchant.slug),status:createdMerchant.status});setPopupCountdown(10);setNotice('邮箱验证成功，入驻申请已提交，等待管理员审核')}else{await profile(s,true);setNotice('登录成功')}}catch(e){setNotice(e.message)}finally{setMerchantConnecting(false);setBusy(false)}}
 async function usernameRegister(){if(!/^[a-z0-9_]{4,24}$/.test(username.trim().toLowerCase()))return setNotice('账号需为4–24位英文字母、数字或下划线');if(password.length<10)return setNotice('密码至少10位');if(!captchaToken)return setNotice('请先完成下方人机验证');setBusy(true);setNotice('');try{await portal({action:'register_username',username:username.trim().toLowerCase(),password,store_name:storeName,contact,description,captcha_proof:captchaToken,...getAccountDeviceInfo()},null);setCaptchaToken('');setPassword('');setMode('login');setMethod('username');setNotice('账号注册及申请已提交。请重新完成人机验证后登录，查看商家审核状态。')}catch(e){setNotice(e.message)}finally{setCaptchaToken('');setCaptchaAttempt(v=>v+1);setBusy(false)}}

 async function sendEmailRecovery(){
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return setNotice('请填写有效邮箱地址');
  if(!captchaToken)return setNotice('请先完成下方人机验证');
  setBusy(true);setNotice('');
  try{await auth('recover',{email:email.trim().toLowerCase(),captcha_proof:captchaToken});setOtpSent(true);setCaptchaToken('');setNotice('重置验证码已发送，请检查邮箱（包括垃圾邮件）')}
  catch(e){setNotice(e.message)}
  finally{setCaptchaToken('');setCaptchaAttempt(v=>v+1);setBusy(false)}
 }
 async function finishEmailRecovery(){
  if(!/^\d{6}$/.test(otp.trim()))return setNotice('请输入6位邮箱验证码');
  if(recoveryNewPassword.length<10)return setNotice('新密码至少10位');
  setBusy(true);setNotice('');
  try{
   const recovered=await auth('verify',{email:email.trim().toLowerCase(),token:otp.trim(),type:'recovery'});
   if(!recovered.access_token)throw Error('邮箱验证未返回有效凭证');
   const response=await fetch(URL+'/auth/v1/user',{method:'PUT',headers:{apikey:KEY,Authorization:'Bearer '+recovered.access_token,'Content-Type':'application/json'},body:JSON.stringify({password:recoveryNewPassword})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.msg||data.message||data.error_description||'密码更新失败');
   setOtp('');setRecoveryNewPassword('');setOtpSent(false);setMode('login');setNotice('邮箱验证成功，密码已重置，请使用新密码登录');
  }catch(e){setNotice(e.message||'密码重置失败')}
  finally{setCaptchaToken('');setCaptchaAttempt(v=>v+1);setBusy(false)}
 }
 async function requestUsernameReset(){
  if(!username.trim())return setNotice('请输入注册时的商家账号');
  if(!captchaToken)return setNotice('请先完成人机验证');
  setBusy(true);setNotice('');
  try{
   const d=await portal({action:'request_username_password_reset',username:username.trim().toLowerCase(),captcha_proof:captchaToken,...getAccountDeviceInfo()},null);
   setCaptchaToken('');
   if(d.code)setResetCodeModal({username:username.trim().toLowerCase(),code:d.code});
   else setNotice(d.message||'若账号存在且此设备为原注册设备，系统将生成临时授权码。');
  }catch(e){setNotice(e.message||'暂时无法申请临时授权码')}
  finally{setCaptchaToken('');setCaptchaAttempt(v=>v+1);setBusy(false)}
 }
 async function finishUsernameReset(){
  if(!resetCodeModal?.code)return setNotice('临时授权码不存在，请重新申请');
  if(recoveryNewPassword.length<10)return setNotice('新密码至少10位');
  if(!captchaToken)return setNotice('请先完成人机验证');
  setBusy(true);setNotice('');
  try{
   await portal({action:'complete_username_password_reset',username:resetCodeModal.username,code:resetCodeModal.code,new_password:recoveryNewPassword,captcha_proof:captchaToken,...getAccountDeviceInfo()},null);
   setResetCodeModal(null);setRecoveryNewPassword('');setCaptchaToken('');setMode('login');setMethod('username');setNotice('密码已重置，请使用新密码登录');
  }catch(e){setNotice(e.message||'密码重置失败')}
  finally{setCaptchaToken('');setCaptchaAttempt(v=>v+1);setBusy(false)}
 }
 async function usernameLogin(){
  if(!username.trim()||!password)return setNotice('请输入商家账号和密码')
  if(Date.now()<lockedUntil)return setNotice('密码错误次数过多，账号已锁定10分钟，请稍后再试。')
  if(!captchaToken)return setNotice('请先完成下方人机验证')
  setBusy(true);setNotice('')
  try{
   const {response,data:result}=await fetchJsonWithTimeout(URL+'/functions/v1/merchant-login',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({identity:username.trim().toLowerCase(),password,captcha_proof:captchaToken,...getAccountDeviceInfo()})})
   if(!response.ok||!result.session?.access_token){
    if(result.code==='ACCOUNT_LOCKED'){setLockedUntil(Date.now()+Number(result.retry_after_seconds||600)*1000);setFailedAttempts(5)}
    else if(result.code==='INVALID_CREDENTIALS')setFailedAttempts(Number(result.failed_attempts||0))
    throw Error(result.error||'登录失败，请检查账号密码。')
   }
   setFailedAttempts(0);setLockedUntil(0)
   const next=result.session
   localStorage.setItem(SK,JSON.stringify(next));setSession(next);setMerchantConnecting(true);await profile(next);setPassword('');setNotice('登录成功，商家资料和最新审核状态已同步')
  }catch(e){setNotice(e.message||'登录失败，请稍后重试。')}
  finally{setCaptchaToken('');setCaptchaAttempt(v=>v+1);setMerchantConnecting(false);setBusy(false)}
 }
 
 async function savePrice(item){const value=Number(prices[item.product_id]);if(!Number.isFinite(value)||value<item.developer_price_cents/100){setNotice('售价不得低于开发商最低价 ¥'+(item.developer_price_cents/100).toFixed(2));return}setBusy(true);try{const d=await portal({action:'set_merchant_product',product_id:item.product_id,price_cents:Math.round(value*100)});setOffers(old=>[...old.filter(x=>x.product_id!==item.product_id),d.product]);setNotice('商品价格已保存，服务器已校验最低价')}catch(e){setNotice(e.message)}finally{setBusy(false)}}
 async function removeProduct(item){if(!window.confirm('确定将「'+item.game+' · '+item.product_name+'」从你的商家店铺中删除？只影响本店展示，不会删除 AeRifvX 开发商商品目录。'))return;setBusy(true);try{const d=await portal({action:'remove_merchant_product',product_id:item.product_id});setOffers(old=>{const next=old.filter(x=>x.product_id!==item.product_id);return [...next,(d.product||{product_id:item.product_id,merchant_price_cents:item.developer_price_cents,active:false})]});setNotice('已从本店删除该开发商商品；开发商商城及其他商家店铺不受影响。')}catch(e){setNotice(e.message)}finally{setBusy(false)}}

 async function addCustomProduct(){
  const price=Number(customPrice),file=customFile,source=customSourceFile,image=customImage;
  if(!customGame.trim()||customGame.trim().length>80||!customName.trim()||customName.trim().length>80||!customContact.trim()||customContact.trim().length>120||!Number.isFinite(price)||price<=0){setNotice('请填写商品分类、商品名称、联系方式和有效售价。');return}
  if(!file){setNotice('必须上传商品原始运行文件后才能发布。');return}
  if(!source){setNotice('必须上传完整源码 ZIP 后才能发布。');return}
  if(customDescription.trim().length>2000||customDuration.trim().length>40){setNotice('商品详情或规格超出长度限制。');return}
  if(image&&(!['image/png','image/jpeg','image/webp'].includes(image.type)||image.size<1||image.size>5*1024*1024)){setNotice('商品图片仅支持 PNG、JPG、WEBP，最大5MB');return}
  if(file.size<1||file.size>200*1024*1024){setNotice('运行文件大小须在1字节至200MB之间');return}
  if(source.size<1||source.size>50*1024*1024||!/\.zip$/i.test(source.name)){setNotice('源码 ZIP 最大50MB，且必须为 ZIP 格式');return}
  if(!session?.user?.id||!merchant?.id){setNotice('登录信息不完整，请重新登录');return}
  setBusy(true);setFileUploading('new-custom');setNotice('');let uploadedPath='',sourcePath='',imagePath='';
  const cleanup=async paths=>{const valid=paths.filter(Boolean);if(valid.length)await fetch(URL+'/storage/v1/object/store-project-files',{method:'DELETE',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prefixes:valid})}).catch(()=>{});if(imagePath)await fetch(URL+'/storage/v1/object/merchant-product-images',{method:'DELETE',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[imagePath]})}).catch(()=>{})};
  try{
   const folder=session.user.id+'/merchant/'+merchant.id+'/';
   const upload=async(f,label,bucket='store-project-files')=>{if(!f)return '';const safeName=f.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100)||label;const path=folder+crypto.randomUUID()+'-'+safeName;const up=await fetch(URL+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':uploadMime(f),'x-upsert':'false','cache-control':'3600'},body:f});const ud=await up.json().catch(()=>({}));if(!up.ok)throw Error(ud.message||ud.error||label+'上传失败');return path};
   if(image)imagePath=await upload(image,'商品图片','merchant-product-images');
   if(file)uploadedPath=await upload(file,'商品运行文件');
   if(source)sourcePath=await upload(source,'源码文件');
   const d=await portal({action:'publish_custom_product_with_file',game:customGame.trim()||'商家自有商品',product_name:customName.trim(),description:customDescription.trim(),contact:customContact.trim(),image_path:imagePath,image_file_name:image?.name||'',image_file_size:image?.size||0,image_mime_type:image?.type||'',duration:customDuration.trim()||'数字商品',price_cents:Math.round(price*100),storage_path:uploadedPath,file_name:file?.name||'',file_size:file?.size||0,mime_type:uploadMime(file),source_storage_path:sourcePath,source_file_name:source?.name||'',source_file_size:source?.size||0,source_mime_type:source?.type||'application/octet-stream'});
   let publishedProduct=d.product,scanMessage='商品已自动审核通过并上架；完整源码正在进行安全扫描与授权机制识别。';
   if(sourcePath){try{const scan=await portal({action:'analyze_custom_product_source',product_id:d.product.product_id});if(scan.product)publishedProduct={...publishedProduct,...scan.product};scanMessage=scan.note||scan.product?.source_analysis_note||'源码扫描已完成。'}catch(scanError){scanMessage='商品已发布，但源码扫描暂未完成：'+(scanError.message||'请稍后刷新重试。')}}
   let catalogRefresh=null,publicListingVisible=false;
   try{
    catalogRefresh=await portal({action:'merchant_catalog'});
    setCustomProducts(catalogRefresh.custom_products||[publishedProduct,...customProducts]);
    const publicListing=await portal({action:'public_storefront',slug:merchant.slug});
    publicListingVisible=(publicListing.products||[]).some(item=>item.product_id===publishedProduct.product_id);
   }catch(refreshError){
    setCustomProducts(old=>[publishedProduct,...old]);
   }
   if(d.file)setProductFiles(old=>[{...d.file,status:publishedProduct.source_adapter_status==='integrated'?'active':d.file.status},...old]);
   setCustomGame('');setCustomName('');setCustomDescription('');setCustomContact('');setCustomImage(null);setCustomPrice('');setCustomFile(null);setCustomSourceFile(null);
   setCustomPublishPopup({product:publishedProduct,publicListingVisible,hasFile:!!d.file,scanMessage})
  }catch(e){await cleanup([uploadedPath,sourcePath]);setNotice(e.message||'商品发布失败')}
  finally{setBusy(false);setFileUploading('')}
 }
 async function changeCustomProductPrice(item){
  const raw=window.prompt('修改「'+item.game+' · '+item.product_name+'」的售价（元）',(item.price_cents/100).toFixed(2));
  if(raw===null)return;
  const value=Number(raw.trim());
  if(!Number.isFinite(value)||value<=0||value>1000000||!/^\d{1,7}(?:\.\d{1,2})?$/.test(raw.trim())){setNotice('请输入大于0且不超过1000000元、最多两位小数的有效价格。');return}
  setBusy(true);setNotice('');
  try{const d=await portal({action:'set_custom_product_price',product_id:item.product_id,price_cents:Math.round(value*100)});setCustomProducts(old=>old.map(x=>x.product_id===item.product_id?{...x,...d.product}:x));setNotice('自有商品售价已保存，公开商家店铺已同步更新')}
  catch(e){setNotice(e.message||'商品售价更新失败')}
  finally{setBusy(false)}
 }
 async function toggleCustomProduct(item){const active=!item.active;if(!window.confirm('确定将「'+item.product_name+'」'+(active?'重新上架':'下架')+'？状态更新后会同步到公开商家店铺。'))return;setBusy(true);try{const d=await portal({action:'set_custom_product_active',product_id:item.product_id,active});setCustomProducts(old=>old.map(x=>x.product_id===item.product_id?{...x,...d.product}:x));setNotice(active?'自有商品已重新上架，公开店铺已同步':'自有商品已下架，公开店铺已同步')}catch(e){setNotice(e.message)}finally{setBusy(false)}}
 async function uploadProjectFiles(){
  if(busy||fileUploading)return
  const ids=selectedFilesFor
  const progress=message=>setFileFeedback({message,failures:[]})
  const error=validateBatch(runtimeFiles,ids)
  if(error||!session?.user?.id||!merchant?.id){progress(error||'登录信息不完整，请重新登录。');return}
  setBusy(true);setFileUploading('batch');setNotice('')
  let current=session
  try {
   const batch=await runFileBatch({ids,files:runtimeFiles,progress,
    async register(id,file){
     if(current.expires_at*1000<=Date.now()+60000)current=await refreshMerchantSession(current)
     const path=await putProjectFile(URL,KEY,current,'merchant/'+merchant.id,file)
     const data=await portal({action:'register_merchant_file',product_id:id,storage_path:path,file_name:file.name,file_size:file.size,mime_type:uploadMime(file)},current)
     setProductFiles(old=>[data.file,...old.filter(f=>f.id!==data.file.id)])
     return data.file
    }
   })
   if(batch.results.length)setRuntimeFiles([])
   setFileFeedback({message:batch.message,failures:batch.failures})
  }finally{setBusy(false);setFileUploading('')}
 }
 async function deleteProjectFile(file){
  if(!window.confirm('永久删除并下架「'+file.file_name+'」（'+file.product_id+'）？订单将不再提供该文件。'))return
  setBusy(true)
  try{
   const result=await portal({action:'delete_merchant_file',file_id:file.id})
   setProductFiles(old=>old.filter(x=>x.id!==file.id))
   setFileFeedback({message:result.message||'文件已删除并下架。',failures:[]})
  }catch(e){setNotice(e.message)}finally{setBusy(false)}
 }
 async function uploadQr(method,file){if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024){setNotice('仅支持 PNG、JPG、WEBP 图片，且不超过5MB');return}if(!session?.user?.id){setNotice('登录凭证缺少用户信息，请重新登录');return}setUploading(method);setNotice('');try{const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=session.user.id+'/'+method+'-'+crypto.randomUUID()+'.'+ext;const r=await fetch(URL+'/storage/v1/object/merchant-payment-qrs/'+path,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':file.type,'x-upsert':'false','cache-control':'3600'},body:file});const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.message||data.error||'收款码上传失败');await portal({action:'save_payment_qr',method,path});setMerchant(old=>({...old,[method+'_qr_path']:path}));setNotice((method==='wechat'?'微信':'支付宝')+'收款码已上传并保存到服务器')}catch(e){setNotice(e.message)}finally{setUploading('')}}
 async function save(){setBusy(true);try{const d=await portal({action:'update_profile',store_name:storeName,contact,description});setMerchant({...merchant,...d.merchant});setNotice('店铺资料已保存')}catch(e){setNotice(e.message)}finally{setBusy(false)}}
 function logout(){setFileProductIds([]);setRuntimeFiles([]);setFileFeedback({message:'',failures:[]});setProductFiles([]);localStorage.removeItem(SK);localStorage.removeItem('aerifvx_merchant_session');setSession(null);setMerchant(null);setOtpSent(false);setPassword('');window.dispatchEvent(new Event('aerifvx-merchant-session'));window.location.hash='#/merchant-admin'}
 useEffect(()=>{if(!session?.access_token)return;let active=true;setMerchantConnecting(true);profile(session,true).catch(e=>{setNotice(e.message||'商家资料读取失败');if(/invalid.*jwt|jwt.*expired|登录状态无效|token is expired/i.test(e.message||'')){localStorage.removeItem(SK);setSession(null)}}).finally(()=>{if(active)setMerchantConnecting(false)});return()=>{active=false}},[])
 useEffect(()=>{if(!session?.access_token)return;const refresh=()=>{if(document.visibilityState==='visible')profile(session,true).catch(e=>setNotice(e.message||'审核状态刷新失败'))};window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}},[session?.access_token])
 async function refreshMerchantStatus(){setBusy(true);setNotice('');try{const latest=await profile(session);setNotice(latest.status==='approved'?'审核状态已更新：已通过。':latest.status==='rejected'?'审核状态已更新：未通过。':'审核状态已更新：等待管理员审核。')}catch(e){setNotice(e.message||'刷新审核状态失败')}finally{setBusy(false)}}
 useEffect(()=>{if(!registrationPopup||popupCountdown<=0)return;const timer=setTimeout(()=>setPopupCountdown(value=>Math.max(0,value-1)),1000);return()=>clearTimeout(timer)},[registrationPopup,popupCountdown])
 async function copyStoreUrl(){if(!registrationPopup?.url)return;try{await navigator.clipboard.writeText(registrationPopup.url);setNotice('专属店铺地址已复制')}catch{const area=document.createElement('textarea');area.value=registrationPopup.url;area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();const copied=document.execCommand('copy');area.remove();setNotice(copied?'专属店铺地址已复制':'复制失败，请长按地址手动复制')}}
 function visitOwnStore(){if(registrationPopup?.slug)window.location.hash='#/merchant/'+registrationPopup.slug}
 return <main className="store-v2 store-ambient-page arx-review-ambient merchant-portal-page">
 {merchantConnecting&&<div className="merchant-connect-overlay" role="status" aria-live="polite"><div className="merchant-connect-panel"><span className="index-no">— AERIFVX / MERCHANT CENTER</span><h2>正在连接商家管理中心</h2><p>正在验证商家身份并同步商品、订单与维护额度…</p><LoadingIndicator label="正在安全连接" variant="fluent-bar"/></div></div>}<div className="store-v2-topbar"><a className="store-v2-brand" href="#/game-store"><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>MERCHANT ONBOARDING / CONTROL</small></span></a><StoreThemeToggle /></div><PageHead className="merchant-portal-hero" eyebrow="AERIFVX / MERCHANT CENTER" title="商家入驻中心" lede="创建商家账号 · 提交店铺资料 · 管理员审核后开通店铺" crumbs={[{label:'MERCHANT'}]}/><section className="section"><div className="container merchant-shell">
 <div className="merchant-theme-bar"><StoreThemeToggle /></div>
 {busy&&<LoadingIndicator label="正在验证身份、获取资料或同步订单…" variant="fluent-bar" />}
 {!session?<><div className="merchant-intro"><span className="index-no">— MERCHANT ONBOARDING</span><h2 className="display-s">加入 AeRifvX 商家生态</h2><p className="muted">账号安全保存在服务器。注册后提交申请，管理员审核通过才会开通店铺。</p></div><div className="store-account merchant-auth-card merchant-login-panel">
 <div className="merchant-tabs"><button className={mode==='register'?'active':''} onClick={()=>{setMode('register');setOtpSent(false)}}>商家注册</button><button className={mode==='login'?'active':''} onClick={()=>{setMode('login');setOtpSent(false);setResetCodeModal(null)}}>商家登录</button><button className={mode==='recover'?'active':''} onClick={()=>{setMode('recover');setOtpSent(false);setResetCodeModal(null);setCaptchaToken('')}}>忘记密码</button></div>
 <div className="merchant-methods"><button className={method==='email'?'active':''} onClick={()=>{setMethod('email');setOtpSent(false)}}>邮箱验证码</button><button className={method==='username'?'active':''} onClick={()=>{setMethod('username');setOtpSent(false)}}>账号密码</button></div>
 {mode==='register'&&<><label className="store-label">店铺名称</label><input className="store-input" value={storeName} onChange={e=>setStoreName(e.target.value)} placeholder="店铺 / 商家名称" maxLength={60}/><label className="store-label">联系方式</label><input className="store-input" value={contact} onChange={e=>setContact(e.target.value)} placeholder="电话、邮箱或其他联系方式" maxLength={120}/><label className="store-label">店铺简介</label><textarea className="store-input merchant-description" value={description} onChange={e=>setDescription(e.target.value)} maxLength={500} placeholder="经营内容与服务特色（选填）"/></>}
 {(mode==='register'||mode==='login'||mode==='recover')&&<><TurnstileCaptcha key={captchaAttempt} onToken={setCaptchaToken} fallbackSupported={(mode==='register'&&method==='username')||(mode==='recover'&&method==='username')}/><p className="store-muted">同一浏览器设备最多绑定 2 个普通用户/商家账号。设备识别使用本地随机标识及浏览器环境信息。</p></>}
 {mode==='recover'?(method==='email'?<><label className="store-label">注册邮箱地址</label><input className="store-input" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="注册时使用的邮箱"/>{otpSent&&<><label className="store-label">邮箱验证码</label><input className="store-input" inputMode="numeric" value={otp} onChange={e=>setOtp(e.target.value)} maxLength={6} placeholder="输入6位验证码"/><label className="store-label">设置新密码（至少10位）</label><input className="store-input" type="password" value={recoveryNewPassword} onChange={e=>setRecoveryNewPassword(e.target.value)} autoComplete="new-password"/></>}<button className="btn btn--primary" disabled={busy||!email.trim()} onClick={otpSent?finishEmailRecovery:sendEmailRecovery}>{otpSent?'验证邮箱并重置密码':'发送密码重置验证码'}</button></>:<><label className="store-label">原注册商家账号</label><input className="store-input" value={username} onChange={e=>setUsername(e.target.value)} placeholder="输入商家账号"/><p className="store-muted">仅允许原注册设备申请临时授权码。更换设备、清除浏览器数据或更换浏览器后，可能无法通过设备核验。</p><button className="btn btn--primary" disabled={busy||!username.trim()} onClick={requestUsernameReset}>验证设备并获取临时授权码</button></>):method==='email'?<><label className="store-label">邮箱地址</label><input className="store-input" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/>{otpSent&&<><label className="store-label">邮箱验证码</label><input className="store-input" inputMode="numeric" value={otp} onChange={e=>setOtp(e.target.value)} maxLength={6} placeholder="输入6位验证码"/></>}<div className="auth-actions">{!otpSent?<button className="btn btn--primary" disabled={busy||!email.trim()||(mode==='register'&&storeName.trim().length<2)} onClick={sendOtp}>{busy?<LoadingIndicator label="发送中" variant="fluent-bar" />:mode==='register'?'发送验证码并注册':'发送登录验证码'}</button>:<><button className="btn btn--primary" disabled={busy||otp.length!==6} onClick={verifyOtp}>{busy?<LoadingIndicator label="验证中" variant="inline" />:'验证并继续'}</button><button className="btn btn--ghost" disabled={busy} onClick={sendOtp}>重新发送</button></>}</div></>:<><label className="store-label">商家账号（4–24位）</label><input className="store-input" value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" placeholder="字母、数字或下划线"/><label className="store-label">密码（至少10位）</label><input className="store-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='register'?'new-password':'current-password'}/><button className="btn btn--primary" disabled={busy||!password||!username.trim()||(mode==='register'&&storeName.trim().length<2)} onClick={mode==='register'?usernameRegister:usernameLogin}>{busy?<LoadingIndicator label="正在登录并验证账号" variant="inline"/>:mode==='register'?'创建账号并提交审核':'商家登录'}</button></>}
 {mode==='login'&&method==='username'&&lockedUntil>Date.now()&&<p className="store-note" role="alert">账号已锁定10分钟，请稍后再试。错误次数达到5次后会自动锁定。</p>}{mode==='login'&&method==='username'&&failedAttempts>0&&lockedUntil===0&&<p className="store-note" role="status">密码错误 {failedAttempts}/5 次，还可尝试 {Math.max(0,5-failedAttempts)} 次。</p>}<p className="store-note">邮箱验证码、账号密码登录、注册及找回密码均需完成人机验证。密码由 Supabase Auth 安全哈希保存，不写入 GitHub。注册后均须管理员审核。</p><div className="merchant-buyer-account-entry"><span className="store-muted">您是来商城购物的普通用户？</span><div className="auth-actions"><a className="btn btn--ghost" href="#/buyer-account">用户登录</a><a className="btn btn--primary" href="#/buyer-account?mode=register">用户注册</a></div></div></div></>:!merchant?<div className="store-account merchant-dashboard merchant-profile-loading" role="status" aria-live="polite"><div className="merchant-dashboard-head"><div><span className="index-no">— MERCHANT ACCOUNT</span><h2 className="display-s">正在连接商家管理中心</h2></div><button className="btn btn--ghost" type="button" onClick={logout}>退出登录</button></div><p className="store-note">{notice||"正在验证登录状态并读取店铺资料，请稍候…"}</p><LoadingIndicator label="正在连接商家管理中心并同步资料" variant="fluent-bar" /><div className="auth-actions"><button className="btn btn--primary" type="button" disabled={busy} onClick={refreshMerchantStatus}>{busy?<LoadingIndicator label="正在重试" variant="fluent-bar" />:"重新连接 / 重试"}</button></div></div>:<div className="store-account merchant-dashboard">
 <div className="merchant-dashboard-head"><div><span className="index-no">— MERCHANT ACCOUNT</span><h2 className="display-s">{merchant?.store_name||'商家工作台'}</h2></div><div className="merchant-dashboard-actions"><button className="btn btn--ghost" type="button" disabled={busy} onClick={refreshMerchantStatus}>{busy?<LoadingIndicator label="刷新中" variant="inline" />:'刷新审核状态'}</button><button className="btn btn--primary store-go-download" type="button" onClick={()=>document.getElementById('merchant-project-downloads')?.scrollIntoView({behavior:'smooth',block:'start'})}>前往下载 ↓</button><button className="btn btn--ghost" onClick={logout}>退出登录</button></div></div>
 <div className={'merchant-status status-'+(merchant?.status||'pending')}><strong>{merchant?.status==='approved'?'入驻审核已通过':merchant?.status==='rejected'?'入驻申请未通过':merchant?.status==='suspended'?'店铺已暂停':'入驻审核中'}</strong><p>{merchant?.status==='approved'?'商家身份已开通，可以管理本店商品、收款码和订单。':merchant?.review_note||'店铺对外营业须通过开发商审核；审核期间仍可登录工作台、维护商品价格和收款码。'}</p>{merchant?.status==='pending'&&<LoadingIndicator label="等待开发商审核入驻申请" variant="bar" />}<p className="store-note">{merchant?.server_enabled&&merchant?.server_expires_at&&new Date(merchant.server_expires_at).getTime()>Date.now()?'服务器维护服务运行中 · 到期时间：'+new Date(merchant.server_expires_at).toLocaleString():'服务器维护欠费或已到期：服务将被开发商暂停。自主购买 ¥6.45 / 24小时。'}</p></div>
 <section className="merchant-maintenance-card" aria-labelledby="merchant-maintenance-title">
  <div className="merchant-maintenance-copy"><span className="index-no">— SERVER MAINTENANCE</span><h3 id="merchant-maintenance-title">服务器维护费用</h3>
   <p>{maintenance?.active?'服务器维护服务正常运行。':'当前服务器维护服务欠费或已到期，请在商家管理后台完成续费申请。'}</p>
   <div className="merchant-maintenance-meta"><strong>¥6.45 / 24小时</strong>{maintenance?.server_expires_at&&<span>服务到期：{new Date(maintenance.server_expires_at).toLocaleString()}</span>}</div>
    <MaintenanceCreditSummary credits={maintenance?.credits} fetchedAt={maintenanceFetchedAt}/>
    <div className="maintenance-purchase-control">
     <div className="maintenance-purchase-heading"><span>选择购买时长（按小时）</span><strong>{maintenanceHours.toLocaleString()} 小时 · ¥{(Math.floor((maintenanceHours*645+12)/24)/100).toFixed(2)}</strong></div>
     <input aria-label="购买服务器维护小时数" type="range" min="1" max="87600" step="1" value={maintenanceHours} onChange={e=>setMaintenanceHours(Number(e.target.value))}/>
     <div className="maintenance-range-ends"><span>1小时 · ¥0.27</span><span>10年 / 87,600小时 · ¥23,542.50</span></div><div className="maintenance-gift-preview"><span>预计增加</span><strong>{Math.floor(maintenanceHours/24)} 天 {maintenanceHours%24} 小时</strong><span>¥{(Math.floor((maintenanceHours*645+12)/24)/100).toFixed(2)}</span></div>
    </div>
   {maintenance?.latest_payment?.status==='pending'&&<div className="merchant-maintenance-pending"><div className="merchant-maintenance-pending-heading"><strong>维护费申请审核中</strong><span>提交时间：{new Date(maintenance.latest_payment.created_at).toLocaleString()}</span></div><LoadingIndicator label="正在审核" variant="fluent-bar" /></div>}
   {maintenance?.latest_payment?.status==='rejected'&&<p className="merchant-maintenance-rejected">最近一次维护费申请未通过：{maintenance.latest_payment.review_note||'请核对付款信息后重新提交。'}</p>}
  </div>
  <div className="merchant-maintenance-actions"><button className="btn btn--primary" type="button" disabled={merchant?.status!=='approved'||maintenance?.latest_payment?.status==='pending'} onClick={()=>{setMaintenancePaymentMessage('');setMaintenancePaymentOpen(true)}}>{maintenance?.active?'续缴维护费':'立即缴纳维护费'} ↗</button><button className="btn btn--ghost maintenance-refresh-button" type="button" aria-busy={maintenanceRefreshing} disabled={busy||maintenanceRefreshing} onClick={refreshMaintenanceStatus}>{maintenanceRefreshing?<span className="maintenance-refresh-loading"><LoadingIndicator label="正在刷新费用状态" variant="fluent-bar" /></span>:'刷新费用状态'}</button></div>
 </section>
 {maintenancePaymentOpen&&<QuickPaymentModal qr={DEV} method={maintenancePaymentMethod} onMethodChange={setMaintenancePaymentMethod} amount={'¥'+(Math.floor((maintenanceHours*645+12)/24)/100).toFixed(2)} title="商家服务器维护费" description={'购买'+maintenanceHours+'小时（'+Math.floor(maintenanceHours/24)+'天'+(maintenanceHours%24)+'小时）服务器维护时间，共计¥'+(Math.floor((maintenanceHours*645+12)/24)/100).toFixed(2)+'。按小时精确计时，最高10年。请使用开发商收款码付款并填写真实交易订单号；开发商核验到账后自动累计到现有维护期限。'} reference={maintenancePaymentReference} onReferenceChange={setMaintenancePaymentReference} onSubmit={submitMaintenancePayment} submitting={maintenancePaymentBusy} message={maintenancePaymentMessage} submitLabel="提交维护费审核" onClose={()=>setMaintenancePaymentOpen(false)}/>}
 <h3>店铺资料</h3><label className="store-label">店铺名称</label><input className="store-input" value={storeName} onChange={e=>setStoreName(e.target.value)} maxLength={60}/><label className="store-label">联系方式</label><input className="store-input" value={contact} onChange={e=>setContact(e.target.value)} maxLength={120}/><label className="store-label">店铺简介</label><textarea className="store-input merchant-description" value={description} onChange={e=>setDescription(e.target.value)} maxLength={500}/><div className="auth-actions"><button className="btn btn--primary" disabled={busy||storeName.trim().length<2} onClick={save}>保存资料</button><span className="muted">{merchant?.username?'账号：'+merchant.username:'邮箱：'+(merchant?.email||'')}</span></div>
 <div className="merchant-manage-block"><div className="merchant-dashboard-head"><div><span className="index-no">— YOUR STORE</span><h3>独立店铺平台</h3></div><a className="store-merchant-entry" href={'#/merchant/'+merchant.slug} target="_blank" rel="noreferrer">访问我的店铺 ↗</a></div>
 <p className="store-note">专属访问地址：<a href={merchantStoreUrl(merchant.slug)} target="_blank" rel="noreferrer">{merchantStoreUrl(merchant.slug)}</a>。该地址只展示你的店铺商品，不包含开发商商城或其他商家商品。</p>
 <div className="merchant-qr-grid"><div><strong>微信收款码</strong><p>{merchant.wechat_qr_path?'已上传，顾客将使用你的收款码':'未上传，顾客将自动使用开发商默认收款码'}</p><img src={merchant.wechat_qr_path?URL+'/storage/v1/object/public/merchant-payment-qrs/'+merchant.wechat_qr_path:'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/wechat-qr.png'} alt="当前微信收款码" style={{display:'block',width:'100%',maxWidth:180,maxHeight:220,objectFit:'contain',margin:'0 0 12px'}}/><label className="btn btn--ghost">上传 / 更换微信收款码<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{uploadQr('wechat',e.target.files?.[0]);e.target.value=''}}/></label>{uploading==='wechat'&&<small>上传中…</small>}</div><div><strong>支付宝收款码</strong><p>{merchant.alipay_qr_path?'已上传，顾客将使用你的收款码':'未上传，顾客将自动使用开发商默认收款码'}</p><img src={merchant.alipay_qr_path?URL+'/storage/v1/object/public/merchant-payment-qrs/'+merchant.alipay_qr_path:'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg'} alt="当前支付宝收款码" style={{display:'block',width:'100%',maxWidth:180,maxHeight:220,objectFit:'contain',margin:'0 0 12px'}}/><label className="btn btn--ghost">上传 / 更换支付宝收款码<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{uploadQr('alipay',e.target.files?.[0]);e.target.value=''}}/></label>{uploading==='alipay'&&<small>上传中…</small>}</div></div>
 </div>
 <div className="merchant-manage-block"><span className="index-no">— PRODUCT MANAGEMENT</span><h3>商品与价格管理</h3><p className="store-note">可先配置本店商品与售价。未配置任何商品时，顾客端自动展示开发商商品；配置后仅展示本店已上架商品。售价不得低于开发商最低价。</p>
 <div className="merchant-product-list">{catalog.map(item=>{const offer=offers.find(x=>x.product_id===item.product_id);return <div className="merchant-product-row" key={item.product_id}><div><strong>{item.game} · {item.product_name}</strong><small>开发商最低价：¥{(item.developer_price_cents/100).toFixed(2)} / {item.duration}</small><small>{offer?.active?'已上架到本店':offer?'已从本店删除':'尚未配置'}</small></div><div className="merchant-price-edit"><label>本店售价（¥）<input className="store-input" type="number" min={(item.developer_price_cents/100).toFixed(2)} step="0.01" value={prices[item.product_id]??(item.developer_price_cents/100).toFixed(2)} onChange={e=>setPrices(old=>({...old,[item.product_id]:e.target.value}))}/></label><button className="btn btn--primary" disabled={busy} onClick={()=>savePrice(item)}>{offer?.active?'保存价格':offer?'恢复上架':'上架到本店'}</button><button className="btn btn--ghost" disabled={busy||!!(offer&&!offer.active)} onClick={()=>removeProduct(item)}>{offer&&!offer.active?'已删除':'从本店删除'}</button></div></div>})}</div>
 {merchant?.server_enabled && <>
 <div className="merchant-custom-product-form">
  <h4>发布自有商品</h4><p className="store-note">无需选择开发商目录，可发布你自己的商品或项目服务。发布后自动审核通过并上架，无需开发商审核商品。授权安全检查独立运行，不会阻止商品展示。</p>
  <label className="store-label">商品分类 <span>· 发布必填</span></label><input className="store-input" value={customGame} onChange={e=>setCustomGame(e.target.value)} maxLength={80} placeholder="必填，例如：自研工具 / 项目服务"/>
  <label className="store-label">商品名称 <span>· 发布必填</span></label><input className="store-input" value={customName} onChange={e=>setCustomName(e.target.value)} maxLength={80} placeholder="必填，填写清晰的商品名称"/>
  <label className="store-label">商品详情 <span>· 可补充，最多2000字</span></label><textarea className="store-input merchant-description" value={customDescription} onChange={e=>setCustomDescription(e.target.value)} maxLength={2000} placeholder="详细介绍商品功能、服务内容、使用条件及注意事项"/><label className="store-label">商品联系方式 <span>· 发布必填</span></label><input className="store-input" value={customContact} onChange={e=>setCustomContact(e.target.value)} maxLength={120} placeholder="必填，填写客服邮箱、手机号或其他可联系渠道"/><label className="store-label">商品展示图片 <span>· 可补充，PNG/JPG/WEBP，最大5MB</span></label><input className="store-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setCustomImage(e.target.files?.[0]||null)}/>{customImage&&<div className="merchant-product-image-preview"><img src={customImagePreview} alt="商品图片预览"/><small>{customImage.name} · {(customImage.size/1048576).toFixed(2)} MB</small></div>}
  <label className="store-label">服务时长 / 规格</label><input className="store-input" value={customDuration} onChange={e=>setCustomDuration(e.target.value)} maxLength={40}/>
  <label className="store-label">售价（¥）<span aria-hidden="true"> · 发布必填</span></label><input className="store-input" type="number" min="0.01" step="0.01" value={customPrice} onChange={e=>setCustomPrice(e.target.value)} placeholder="例如 29.90"/>
  <label className="store-label">商品原始运行文件 <span>· 发布必填，最大200MB</span></label><input className="store-input" type="file" onChange={e=>setCustomFile(e.target.files?.[0]||null)} accept=".zip,.7z,.rar,.apk,application/vnd.android.package-archive,.exe,.msi,.dmg,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.json,.js,.mjs,.cjs,.ts,.py,.html,.css,.png,.jpg,.jpeg,.webp"/>
  {customFile&&<small className="store-note">运行文件：{customFile.name} · {(customFile.size/1048576).toFixed(2)} MB</small>}
  <label className="store-label">完整源码工程文件 <span>· 发布必填，ZIP格式，最大50MB</span></label><input className="store-input" type="file" accept=".zip" onChange={e=>setCustomSourceFile(e.target.files?.[0]||null)}/>
  {customSourceFile&&<small className="store-note">源码工程：{customSourceFile.name} · {(customSourceFile.size/1048576).toFixed(2)} MB。源码已安全保存，自动进行 ZIP 安全扫描与授权机制识别；不向买家开放。</small>}
  <button className="btn btn--primary" disabled={busy||!customGame.trim()||!customName.trim()||!customContact.trim()||!customPrice||!customFile||!customSourceFile} onClick={addCustomProduct}>{busy&&fileUploading==='new-custom'?'正在发布商品…':'确认发布商品'}</button>
 </div>
 {customProducts.length>0&&<div className="merchant-product-list"><h4>本店自有商品</h4>{customProducts.map(item=><article className="merchant-product-row" key={item.product_id}><div><strong>{item.game} · {item.product_name}</strong>{item.image_path&&<img className="merchant-product-admin-thumb" src={URL+'/storage/v1/object/public/merchant-product-images/'+item.image_path} alt={item.product_name}/>}<small>¥{(item.price_cents/100).toFixed(2)} · {item.duration} · {item.active?'已上架':'已下架'}</small><small>联系方式：{item.contact||'未填写'}</small><small>商品详情：{item.description}</small><small>商品编号：{item.product_id}</small><button className="btn btn--ghost" type="button" disabled={busy} onClick={()=>changeCustomProductPrice(item)}>修改售价</button><small>源码检测：{item.source_analysis_status==='not_provided'?'未上传源码':item.source_analysis_status==='completed'?'已完成':item.source_analysis_status==='failed'?'检测失败':item.source_analysis_status==='scanning'?'扫描中':'等待扫描'} · 授权模式：{item.authorization_mode==='central'?'AeRifvX中央授权':item.authorization_mode==='merchant'?'商家原有授权':item.authorization_mode==='needs_central_integration'?(item.source_adapter_status==='integrated'?'中央授权':'待接入中央授权'):item.authorization_mode==='needs_review'?'授权安全检查中（不影响上架）':'待识别'}</small><small>{(item.source_analysis_note||item.description)+' · 工程类型：'+(item.source_project_type||'待识别')+' · 适配状态：'+(item.source_adapter_status==='integrated'?'已接入 SDK':item.source_adapter_status==='candidate'?'可进入隔离构建评估':item.source_adapter_status==='manual_review'?'需人工适配评估':item.source_adapter_status==='unsupported'?'暂不支持自动适配':'待评估')}</small></div><button className={item.active?"btn btn--ghost":"btn btn--primary"} disabled={busy} onClick={()=>toggleCustomProduct(item)}>{item.active?"下架":"重新上架"}</button></article>)}</div>}
 <div className="merchant-manage-block" id="merchant-project-downloads" style={{scrollMarginTop:'90px'}}><h4>项目文件上传 / 下载管理</h4>
 <p className="store-note">APK 经格式检查后原样保存，仅向符合下载条件的订单开放。独立 Node.js 或 Python 入口可尝试接入授权 SDK。其他待适配文件保持私有。<a href="https://github.com/zhengqing634-source/aerifvx-site/blob/main/public/aerifvx-license-sdk/README.md" target="_blank" rel="noreferrer">查看接入说明</a></p>
 <div className="arx-merchant-files">
  <ProductPicker products={fileChoices} ids={selectedFilesFor} onChange={setFileProductIds} disabled={busy||!!fileUploading}/>
  <RuntimePicker files={runtimeFiles} count={selectedFilesFor.length} onChange={setRuntimeFiles} disabled={busy||!!fileUploading}/>
  <button className="btn btn--ghost" type="button" disabled={busy||!!fileUploading||!selectedFilesFor.length||!runtimeFiles.length} onClick={uploadProjectFiles}>{fileUploading==='batch'?'上传与检查中…':'上传到所选商品'}</button>
  <UploadFeedback {...fileFeedback}/>
  {productFiles.length===0&&<p className="store-note">暂无项目运行文件。</p>}
  {productFiles.map(file=><div className="merchant-file-product" key={file.id}>
    <strong>{productNames.get(file.product_id)||file.product_id}</strong>
    <div className="merchant-file-row"><span>{file.file_name} · {(file.file_size/1048576).toFixed(2)} MB · {file.status==='pending_sdk'?'待适配，禁止下载':'可下载'}</span>
    <button className="btn btn--ghost" type="button" disabled={busy||!!fileUploading} onClick={()=>deleteProjectFile(file)}>删除并下架</button></div>
  </div>)}
 </div>
 </div>
 </>}
 </div>
 <div className="merchant-manage-block"><details className="merchant-order-section"><summary><span className="index-no">— STORE ORDERS</span><strong>本店订单 · {orders.length} 条</strong><span>默认全部收起，点击展开</span></summary><div className="merchant-order-section-body"><div className="auth-actions" style={{justifyContent:'space-between',alignItems:'center'}}><h3>待核验订单及历史订单</h3><button type="button" className="btn btn--ghost" disabled={busy||!orders.some(o=>o.payment_status==='pending'&&o.payment_review_status==='not_submitted')} onClick={archiveAllPendingOrders}>归档未提交审核订单</button></div>{orders.length?orders.map(o=><div className="merchant-order-row" key={o.id}><strong>{o.selected_game} · {o.product_id} · ¥{(o.amount_cents/100).toFixed(2)}</strong><small>{o.customer_email} · {new Date(o.created_at).toLocaleString()}</small><small>支付：{o.payment_method==='wechat'?'微信':'支付宝'} · 状态：{o.payment_review_status==='pending'?<LoadingIndicator label="审核中" variant="inline" />:o.payment_review_status==='approved'?'已通过':o.payment_review_status==='rejected'?'已拒绝':'未提交'}</small></div>):<p className="store-note">暂无订单。</p>}</div></details></div>
</div>}
 {notice&&<div className="store-message" role="status">{notice}</div>}{mode==='login'&&method==='username'&&failedAttempts>0&&lockedUntil===0&&<p className="store-note">密码错误 {failedAttempts}/5 次，还可尝试 {Math.max(0,5-failedAttempts)} 次。</p>}<p className="merchant-back"><a href="#/game-store">← 返回游戏工具商城</a></p></div></section>
 {resetCodeModal&&<div className="merchant-link-overlay" role="dialog" aria-modal="true" aria-labelledby="merchant-reset-title"><div className="merchant-link-modal"><span className="index-no">— DEVICE VERIFIED / PASSWORD RECOVERY</span><h2 id="merchant-reset-title">临时授权码已生成</h2><p>请在原注册设备上完成重置。授权码仅显示一次，10分钟内有效；请勿转发给他人。</p><div className="merchant-link-address"><strong style={{fontSize:'1.25rem',letterSpacing:'.12em'}}>{resetCodeModal.code}</strong><button type="button" onClick={()=>navigator.clipboard?.writeText(resetCodeModal.code).then(()=>setNotice('临时授权码已复制')).catch(()=>setNotice('复制失败，请手动复制'))}>复制授权码</button></div><label className="store-label">新密码（至少10位）</label><input className="store-input" type="password" value={recoveryNewPassword} onChange={e=>setRecoveryNewPassword(e.target.value)} autoComplete="new-password"/><TurnstileCaptcha onToken={setCaptchaToken} fallbackSupported={true}/><div className="merchant-link-actions"><button type="button" className="btn btn--primary" disabled={busy||recoveryNewPassword.length<10||!captchaToken} onClick={finishUsernameReset}>{busy?'正在重置…':'确认重置密码'}</button><button type="button" className="btn btn--ghost" disabled={busy} onClick={()=>{setResetCodeModal(null);setRecoveryNewPassword('');setCaptchaToken('')}}>关闭</button></div><small>授权码过期或关闭弹窗后，请重新验证设备申请。</small></div></div>}{registrationPopup&&<div className="merchant-link-overlay" role="dialog" aria-modal="true" aria-labelledby="merchant-link-title"><div className="merchant-link-modal"><div className="merchant-link-orbit" aria-hidden="true"><span></span><span></span><span></span></div><span className="index-no">— YOUR STORE IS READY</span><h2 id="merchant-link-title">专属商家访问地址已生成</h2><p>这是你的独立店铺入口，请复制并妥善保存。管理员审核通过后，顾客即可通过此地址访问你的店铺。</p><div className="merchant-link-address"><span>{registrationPopup.url}</span><button type="button" onClick={copyStoreUrl}>复制地址</button></div><div className="merchant-link-status">{registrationPopup.status==='approved'?'审核已通过，可以访问店铺':'当前状态：等待管理员审核。地址已生成，正式营业需审核通过。'}</div><div className="merchant-link-actions"><button type="button" className="btn btn--primary" onClick={visitOwnStore}>访问我的店铺 <span aria-hidden="true">↗</span></button><button type="button" className="btn btn--ghost" disabled={popupCountdown>0} onClick={()=>setRegistrationPopup(null)}>{popupCountdown>0?popupCountdown+' 秒后可关闭':'关闭弹窗'}</button></div><small>访问按钮可立即跳转；弹窗将在倒计时结束后允许关闭。</small></div></div>}
 {customPublishPopup&&<div className="store-v2-modal-backdrop merchant-publish-success-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setCustomPublishPopup(null)}}><section className="store-v2-payment-modal merchant-publish-success-card" role="dialog" aria-modal="true" aria-labelledby="merchant-publish-success-title" onMouseDown={e=>e.stopPropagation()}><button type="button" className="store-v2-modal-close" aria-label="关闭发布成功提示" onClick={()=>setCustomPublishPopup(null)}>×</button><div className="merchant-publish-success-orbit" aria-hidden="true"><span>✓</span></div><span className="store-v2-kicker">AERIFVX / MERCHANT PRODUCT</span><h2 id="merchant-publish-success-title">{customPublishPopup.publicListingVisible?'商品发布成功':'商品发布已提交'}</h2><p>{customPublishPopup.publicListingVisible?'商品已自动审核通过，并已在公开商家店铺确认显示。':'发布记录已保存，但公开店铺接口暂未返回该商品；请稍后刷新店铺复查。'}</p><div className="merchant-publish-success-info"><strong>{customPublishPopup.product?.game} · {customPublishPopup.product?.product_name}</strong><span>商品编号：{customPublishPopup.product?.product_id}</span><span>售价：¥{((customPublishPopup.product?.price_cents||0)/100).toFixed(2)}</span><span>{customPublishPopup.hasFile?'运行文件已关联。':'未上传运行文件，当前商品没有可下载内容。'}</span></div><div className="merchant-publish-success-status">{customPublishPopup.scanMessage}</div><div className="merchant-publish-success-actions"><button type="button" onClick={()=>setCustomPublishPopup(null)}>完成</button><button type="button" onClick={()=>{setCustomPublishPopup(null);window.open('#/merchant/'+merchant.slug,'_blank','noopener,noreferrer')}}>查看我的店铺 ↗</button></div><small>商品展示审核已自动通过；授权安全核验与购买交付状态独立处理。</small></section></div>}
 </main>
}