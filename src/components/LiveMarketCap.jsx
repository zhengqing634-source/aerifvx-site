/**
 * LiveMarketCap — 实时市值展示
 * ---------------------------------------------------------------
 * 基于 useLiveMarketCap：按合约地址获取实时市值，每 1 小时自动更新。
 * variant="full"    项目详情页完整卡片（大数字 + 价格 + 来源 + 更新时间）
 * variant="compact" 项目列表紧凑行（单行摘要）
 */
import React from 'react'
import useLiveMarketCap from '../hooks/useLiveMarketCap'

const REFRESH_NOTE = '每 1 小时自动更新'

function fmtCny(v) {
  if (v == null || !isFinite(v)) return '—'
  if (v >= 1e8) return `¥${(v / 1e8).toFixed(2)} 亿`
  if (v >= 1e4) return `¥${(v / 1e4).toFixed(2)} 万`
  return `¥${v.toFixed(2)}`
}

function fmtUsd(v) {
  if (v == null || !isFinite(v)) return '—'
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `$${(v / 1e3).toFixed(2)}K`
  return `$${v.toFixed(2)}`
}

function fmtPrice(v) {
  if (v == null || !isFinite(v)) return '—'
  if (v >= 1) return v.toFixed(4)
  return v.toPrecision(4)
}

const liveDotStyle = {
  width: 8,
  height: 8,
  borderRadius: '50%',
  background: '#4ade80',
  animation: 'dotBlink 1.6s ease-in-out infinite',
  display: 'inline-block'
}

export default function LiveMarketCap({ feed, variant = 'full' }) {
  const m = useLiveMarketCap(feed)

  if (!feed) return null

  /* ---------- 紧凑行（列表卡片用） ---------- */
  if (variant === 'compact') {
    const label =
      m.status === 'live'
        ? `${fmtCny(m.marketCapCny)}${m.cnyApprox ? '（≈）' : ''}`
        : m.status === 'cached'
          ? `${fmtCny(m.marketCapCny)}（缓存）`
          : m.status === 'loading'
            ? '获取中…'
            : '暂未获取到'
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', alignItems: 'baseline', gap: '0.5rem' }}>
        <span className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
          <span style={liveDotStyle} aria-hidden="true" />
          实时市值
        </span>
        <span className="tnum">{label}</span>
      </div>
    )
  }

  /* ---------- 完整卡片（详情页用） ---------- */
  return (
    <div className="metric-display" style={{ display: 'grid', gap: '1.15rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
        <span className="status-badge live">
          <i className="pulse-dot" aria-hidden="true" />
          实时数据
        </span>
        <span className="fine">{REFRESH_NOTE} · 基于链上合约地址</span>
      </div>

      {m.status === 'loading' && (
        <div className="muted" style={{ fontSize: '1.05rem' }}>正在获取实时市值…</div>
      )}

      {m.status === 'error' && (
        <div>
          <div style={{ fontSize: 'clamp(1.6rem, 4vw, 2.4rem)', fontFamily: 'var(--font-display)', fontWeight: 650 }}>暂未获取到实时数据</div>
          <p className="fine" style={{ marginTop: '0.75rem', maxWidth: '58ch' }}>
            实时行情接口暂时不可用或该合约尚无公开市场数据。你仍可查看上方「发布时市值 / 当前统计市值」的历史统计数据。
          </p>
          <button
            type="button"
            className="btn btn--ghost"
            style={{ marginTop: '1rem' }}
            onClick={m.refresh}
          >
            重新获取
          </button>
        </div>
      )}

      {(m.status === 'live' || m.status === 'cached') && (
        <>
          <div>
            <div
              style={{
                fontSize: 'clamp(2.4rem, 6vw, 4.25rem)',
                fontFamily: 'var(--font-display)',
                fontWeight: 700,
                letterSpacing: '-0.03em',
                lineHeight: 1.05
              }}
              className="tnum"
            >
              {fmtCny(m.marketCapCny)}
              {m.cnyApprox ? <span style={{ fontSize: '0.45em', fontWeight: 500, marginLeft: '0.5rem' }}>≈</span> : null}
            </div>
            <div className="muted tnum" style={{ marginTop: '0.55rem', fontSize: '1.02rem' }}>
              ≈ {fmtUsd(m.marketCapUsd)}
              {m.priceUsd != null && (
                <span style={{ marginLeft: '1rem' }}>
                  {m.symbol ? `${m.symbol} ` : ''}价格 ${fmtPrice(m.priceUsd)} USD
                  {m.priceCny != null ? `（¥${fmtPrice(m.priceCny)}）` : ''}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem 1.5rem', alignItems: 'baseline' }}>
            <span className="fine">
              数据更新时间：<span className="tnum">{m.lastUpdatedLabel}</span>
            </span>
            {m.status === 'cached' && (
              <span className="fine" style={{ color: '#f0b429' }}>
                ⚠ 行情接口更新失败，当前展示最近一次缓存数据
              </span>
            )}
            {m.sourceUrl && (
              <a className="fine" href={m.sourceUrl} target="_blank" rel="noopener noreferrer">
                数据来源：{m.source} ↗
              </a>
            )}
            <button
              type="button"
              className="fine"
              onClick={m.refresh}
              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--ice-400)', font: 'inherit' }}
            >
              立即刷新 ↻
            </button>
          </div>

          <p className="fine" style={{ maxWidth: '62ch' }}>
            实时市值由公开行情数据源按合约地址自动获取（统计口径：当前价格 × 市值口径以数据源为准），
            {m.cnyApprox ? '人民币金额按参考汇率换算，仅供参考。' : '人民币金额由数据源直接提供。'}
            加密资产价格波动剧烈，本数据不构成任何投资建议。
          </p>
        </>
      )}
    </div>
  )
}
