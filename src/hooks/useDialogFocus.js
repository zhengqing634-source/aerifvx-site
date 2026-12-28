import {useRef,useLayoutEffect} from 'react'

export default function useDialogFocus(open,close) {
  const ref=useRef(null)
  const latest=useRef(close)
  latest.current=close
  useLayoutEffect(()=>{
    const panel=ref.current
    if(!open || !panel) return
    const previous=document.activeElement
    const selectors='button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, [tabindex="0"]'
    const controls=()=>[...panel.querySelectorAll(selectors)].filter(el=>el.tabIndex>=0 && el.getClientRects().length && getComputedStyle(el).visibility!=='hidden')
    const focus=el=>el?.focus({preventScroll:true})
    focus(controls()[0] || panel)
    function key(e){
      if(e.defaultPrevented || e.isComposing) return
      const dialogs=document.querySelectorAll('[role="dialog"][aria-modal="true"]')
      if(dialogs[dialogs.length-1]!==panel) return
      if(e.key==='Escape'){e.preventDefault();latest.current?.();return}
      if(e.key!=='Tab') return
      const items=controls(), index=items.indexOf(document.activeElement)
      if(index<0 || (e.shiftKey ? index===0 : index===items.length-1)){
        e.preventDefault()
        focus(items[e.shiftKey?items.length-1:0] || panel)
      }
    }
    document.addEventListener('keydown',key)
    return ()=>{
      document.removeEventListener('keydown',key)
      if(previous?.isConnected && (panel.contains(document.activeElement)||document.activeElement===document.body)) focus(previous)
    }
  },[open])
  return ref
}
