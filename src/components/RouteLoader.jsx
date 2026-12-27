import React, { useEffect, useState } from 'react'
import LoadingIndicator from './LoadingIndicator'

/**
 * 路由加载动画（懒加载过渡）
 * - 常规：Microsoft Fluent 横向进度线
 * - 网络不佳（>1.8s）：追加「网络较慢」呼吸动画
 * - 长时间无响应（>8s）：提供重新加载入口
 */
export default function RouteLoader() {
  const [slow, setSlow] = useState(false)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    const t1 = setTimeout(() => setSlow(true), 1800)
    const t2 = setTimeout(() => setStuck(true), 8000)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [])

  return (
    <div className="route-loader" role="status" aria-label="页面加载中">
      <div className="loader-stack">
        <LoadingIndicator label={slow ? "网络较慢，正在努力加载…" : "正在载入页面…"} variant="fluent-bar" />

        {slow && !stuck && (
          <div className="slow-note" role="status">
            <p>连接仍在进行，请保持网络畅通。</p>
          </div>
        )}

        {stuck && (
          <div className="slow-note" role="status">
            <p>加载时间较长，可能是网络不稳定</p>
            <button type="button" className="btn btn--ghost" onClick={() => window.location.reload()}>
              重新加载
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
