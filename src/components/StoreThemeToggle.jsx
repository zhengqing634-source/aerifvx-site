import React,{useLayoutEffect,useState} from 'react'
import '../styles/theme-transition.css'

const STORAGE_KEY='aerifvx-theme'

export default function StoreThemeToggle(){
 const [theme,setTheme]=useState(()=>{try{return localStorage.getItem(STORAGE_KEY)==='light'?'light':'dark'}catch{return 'dark'}})
 const [isChanging,setIsChanging]=useState(false)
 useLayoutEffect(()=>{
  document.body.classList.toggle('light',theme==='light')
  try{localStorage.setItem(STORAGE_KEY,theme)}catch{}
 },[theme])
 const changeTheme=()=>{
  if(isChanging)return
  const next=theme==='dark'?'light':'dark'
  const applyTheme=()=>{
   document.body.classList.toggle('light',next==='light')
   try{localStorage.setItem(STORAGE_KEY,next)}catch{}
   setTheme(next)
  }
  setIsChanging(true)
  // View Transitions captures the current page and reveals the new theme without scaling the page.
  if(typeof document.startViewTransition==='function'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   const transition=document.startViewTransition(applyTheme)
   transition.finished.then(()=>setIsChanging(false),()=>setIsChanging(false))
  }else{
   applyTheme()
   window.setTimeout(()=>setIsChanging(false),180)
  }
 }
 return <button type="button" className="store-theme-toggle" aria-label={theme==='dark'?'切换浅色模式':'切换深色模式'} aria-pressed={theme==='light'} aria-busy={isChanging} onClick={changeTheme} disabled={isChanging}>
  <span aria-hidden="true">{theme==='dark'?'☼':'☾'}</span>{theme==='dark'?'浅色模式':'深色模式'}
 </button>
}
