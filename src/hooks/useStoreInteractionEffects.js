import { useEffect } from 'react'

const SELECTOR = [
  '.store-v2-tools .store-v2-logout',
  '.store-v2-actionbar a',
  '.store-v2-filter button',
  '.store-v2-methods button',
  '.store-v2-submit',
  '.store-v2-order-actions button',
  '.store-v2-files > button',
  '.store-v2-modal-close',
  '.store-v2-payment-modal button',
  '.store-v2-payment-modal a'
].join(',')

function reducedMotion(){
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function setOrigin(node,event){
  const rect=node.getBoundingClientRect()
  const x=Math.max(0,Math.min(rect.width,event.clientX-rect.left))
  const y=Math.max(0,Math.min(rect.height,event.clientY-rect.top))
  node.style.setProperty('--arx-ripple-x',(x/Math.max(1,rect.width)*100).toFixed(2)+'%')
  node.style.setProperty('--arx-ripple-y',(y/Math.max(1,rect.height)*100).toFixed(2)+'%')
}

export default function useStoreInteractionEffects(){
  useEffect(()=>{
    const root=document.querySelector('.store-v2')
    if(!root)return undefined
    const targetFrom=event=>{
      const node=event.target instanceof Element?event.target.closest(SELECTOR):null
      return node&&(root.contains(node)||node.closest('.store-v2-payment-modal'))&&!node.disabled?node:null
    }
    const pulses=new WeakMap()
    const onPointerDown=event=>{
      if(event.button!==0 || event.isPrimary===false)return
      if(reducedMotion())return
      const node=targetFrom(event)
      if(!node)return
      setOrigin(node,event)
      if(node.animate){
        pulses.get(node)?.cancel()
        pulses.set(node,node.animate([{scale:'1'},{scale:'.968',offset:.3},{scale:'1'}],{duration:215,easing:'ease-out'}))
      }
      if(node.classList.contains('arx-ripple-active'))return
      node.classList.add('arx-ripple-active')
    }
    const onAnimationEnd=event=>{
      if(event.animationName==='arxStoreControlRipple')event.target.classList.remove('arx-ripple-active')
    }
    document.addEventListener('pointerdown',onPointerDown,{passive:true})
    document.addEventListener('animationend',onAnimationEnd,true)
    return()=>{
      document.removeEventListener('pointerdown',onPointerDown)
      document.removeEventListener('animationend',onAnimationEnd,true)
    }
  },[])
}
