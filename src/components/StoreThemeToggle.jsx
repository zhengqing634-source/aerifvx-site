import React,{useLayoutEffect,useState} from 'react'
import '../styles/theme-transition.css'

/* Shared theme preference for the entire site, public stores and Android WebView. */
const STORAGE_KEY='aerifvx-theme'

export default function StoreThemeToggle(){
 const [theme,setTheme]=useState(()=>{try{return localStorage.getItem(STORAGE_KEY)==='light'?'light':'dark'}catch{return 'dark'}})
 const [transitionTheme,setTransitionTheme]=useState(null)
 useLayoutEffect(()=>{
  document.body.classList.toggle('light',theme==='light')
  try{localStorage.setItem(STORAGE_KEY,theme)}catch{}
 },[theme])
 const changeTheme=()=>{
  if(transitionTheme)return
  const next=theme==='dark'?'light':'dark'
  setTransitionTheme(next)
  setTheme(next)
 }
 return <>
  <button type="button" className="store-theme-toggle" aria-label={theme==='dark'?'切换浅色模式':'切换深色模式'} aria-pressed={theme==='light'} onClick={changeTheme}>
   <span aria-hidden="true">{theme==='dark'?'☼':'☾'}</span>{theme==='dark'?'浅色模式':'深色模式'}
  </button>
  {transitionTheme&&<div key={transitionTheme} className={'arx-theme-wipe arx-theme-wipe--'+transitionTheme} aria-hidden="true" onAnimationEnd={()=>setTransitionTheme(null)} />}
 </>
}
