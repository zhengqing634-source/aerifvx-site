import React, { useEffect, useState } from 'react'

// A failed origin probe with an active connection must never block the shop.
export default function ConnectionNotice({ onRetry }) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 8000)
    return () => clearTimeout(timer)
  }, [])
  if (!visible) return null
  return <div className="site-connection-note" role="status">
    <span>暂时无法确认主站连接，可继续浏览。</span>
    <button type="button" onClick={onRetry}>重试</button>
    <button type="button" aria-label="关闭连接提示" onClick={() => setVisible(false)}>×</button>
  </div>
}
