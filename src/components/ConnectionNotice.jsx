import React,{useEffect,useState} from 'react'

export default function ConnectionNotice(){
  const [notice,setNotice]=useState(navigator.onLine?'':'当前离线，请检查网络连接')
  useEffect(()=>{
    let timer
    function offline(){
      clearTimeout(timer)
      setNotice('当前离线。如已付款，请联网后先查询订单，勿重复支付。')
    }
    function online(){
      setNotice('网络已连接，可刷新订单确认最新状态。')
      timer=setTimeout(()=>setNotice(''),3500)
    }
    window.addEventListener('offline',offline)
    window.addEventListener('online',online)
    return ()=>{
      clearTimeout(timer)
      window.removeEventListener('offline',offline)
      window.removeEventListener('online',online)
    }
  },[])
  return notice ? <div role="status" style={{position:'fixed',zIndex:2147483646,top:'calc(12px + env(safe-area-inset-top))',left:'50%',transform:'translateX(-50%)',width:'max-content',maxWidth:'85vw',background:'#12263d',color:'white',padding:'10px 16px',borderRadius:16,fontSize:14,boxShadow:'0 4px 22px #0003',pointerEvents:'none'}}>{notice}</div>:null
}
