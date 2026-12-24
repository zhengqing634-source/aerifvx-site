import React from 'react'
import '../styles/loading-indicator.css'

export default function LoadingIndicator({ label = '正在加载', variant = 'ring', active = true }) {
  if (!active) return null
  return (
    <span className={'arx-loading arx-loading--' + variant} role="status" aria-live="polite">
      {variant !== 'fluent-bar' && <span className="arx-loading-ring" aria-hidden="true" />}
      <span className="arx-loading-label">{label}</span>
      {(variant === 'bar' || variant === 'fluent-bar') && <span className="arx-loading-track" aria-hidden="true"><i /></span>}
    </span>
  )
}
