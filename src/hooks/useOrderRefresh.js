import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'

// Only run read-only lookups here. Creating orders and submitting payments are never replayed.
export default function useOrderRefresh(order,blocked,read,apply,scope='') {
  const latest=useRef(null)
  const running=useRef(null)
  const [refreshing,setRefreshing]=useState(false)
  const [issue,setIssue]=useState('')
  const id=order?.id
  const review=order?.payment_review_status
  const paid=order?.payment_status==='paid'
  const interval=order?.payment_status==='cancelled' ? 0 : review==='pending' ? 8000 :
    paid && (order.license?.status==='active' || ['awaiting_review','awaiting_integration','pending','processing'].includes(order.delivery_status)) ? 20000 : 0

  useLayoutEffect(()=>{ latest.current={order,blocked,read,apply} })
  const cancel=useCallback(()=>{
    const request=running.current
    if(!request) return
    running.current=null
    clearTimeout(request.timer)
    request.controller.abort()
  },[])
  useLayoutEffect(()=>{
    setRefreshing(false)
    setIssue('')
    return cancel
  },[id,scope,blocked,cancel])

  const query=useCallback(async (manual=false)=>{
    const snapshot=latest.current
    if(snapshot.blocked || !snapshot.order?.id || document.hidden) return
    if(!snapshot.order.guest_token){
      if(manual) setIssue('缺少查询凭证，请从订单与下载中心查询。')
      return
    }
    if(!navigator.onLine){
      if(manual) setIssue('当前离线，请联网后查询。')
      return
    }
    if(running.current){
      if(manual) setRefreshing(true)
      return
    }
    const controller=new AbortController()
    const request={controller,timer:setTimeout(()=>controller.abort(),15000)}
    running.current=request
    if(manual) setRefreshing(true)
    try {
      const result=await snapshot.read(controller.signal)
      if(running.current!==request || latest.current.order!==snapshot.order) return
      if(controller.signal.aborted) throw new Error('timeout')
      if(result?.id!==snapshot.order.id) throw new Error('订单信息不匹配，请刷新后重试。')
      latest.current.apply(result,manual)
      setIssue('')
    } catch(error) {
      if(running.current!==request || latest.current.order!==snapshot.order) return
      setIssue(controller.signal.aborted ? '查询超时，请刷新订单，勿重复付款。' :
        manual && error.message && !(error instanceof TypeError) ? error.message : '暂未同步，当前显示上次订单状态。')
    } finally {
      clearTimeout(request.timer)
      if(running.current===request){
        running.current=null
        setRefreshing(false)
      }
    }
  },[])

  useEffect(()=>{
    if(!id || blocked || order?.payment_status==='cancelled') return
    let timer
    function schedule(resume){
      clearInterval(timer)
      if(document.hidden || !navigator.onLine) return
      if(resume && (interval || review==='not_submitted')) query()
      if(interval) timer=setInterval(()=>query(),interval)
    }
    const sync=()=>schedule(true)
    const restore=event=>{if(event.persisted) sync()}
    schedule(false)
    window.addEventListener('online',sync)
    window.addEventListener('offline',sync)
    window.addEventListener('pageshow',restore)
    document.addEventListener('visibilitychange',sync)
    return ()=>{
      clearInterval(timer)
      window.removeEventListener('online',sync)
      window.removeEventListener('offline',sync)
      window.removeEventListener('pageshow',restore)
      document.removeEventListener('visibilitychange',sync)
    }
  },[id,scope,blocked,interval,review,order?.payment_status,query])
  return {refresh:()=>query(true),refreshing,issue}
}

// A different tab may have created a newer order or cleared this device's record.
export function updateSavedOrder(key,order) {
  try {
    const saved=JSON.parse(localStorage.getItem(key)||'null')
    if(saved?.id===order.id && saved.guest_token===order.guest_token){
      localStorage.setItem(key,JSON.stringify(order))
    }
  } catch { /* The current page can still show the server response. */ }
}
