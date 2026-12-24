import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import useSEO from '../hooks/useSEO'
import PageHead from '../components/PageHead'
import Reveal from '../components/Reveal'
import CountUp from '../components/CountUp'
import GlowCard from '../components/GlowCard'
import Accordion from '../components/Accordion'
import Btn from '../components/Btn'
import LiveMarketCap from '../components/LiveMarketCap'
import {
  cryptoProjects,
  cryptoStats,
  cryptoFaq,
  shopProducts,
  shopStyleRefs,
  servicePriceRefs
} from '../data/siteData'

/** 项目状态筛选项（全部 / 各状态） */
const STATUS_FILTERS = ['全部', ...Array.from(new Set(cryptoProjects.map((p) => p.status)))]

/** 商品分类筛选项 */
const SHOP_CATEGORIES = ['全部', ...Array.from(new Set(shopProducts.map((p) => p.category)))]

export default function Crypto() {
  useSEO({
    title: '加密生态',
    description:
      'AeRifvX 加密生态展示中心：项目介绍、区块链网络、发展历程与风险提示。企业 Q3 数据统计下加密项目市值合计约人民币 39.76 亿元。'
  })

  /* ── 交互：项目状态筛选 ── */
  const [statusFilter, setStatusFilter] = useState('全部')
  const shownProjects = useMemo(
    () =>
      statusFilter === '全部'
        ? cryptoProjects
        : cryptoProjects.filter((p) => p.status === statusFilter),
    [statusFilter]
  )

  /* ── 交互：商品筛选 / 排序 / 币种切换 / 样式选择 ── */
  const [shopCategory, setShopCategory] = useState('全部')
  const [shopSort, setShopSort] = useState('默认')
  const [currency, setCurrency] = useState('CNY')
  const [pickedStyles, setPickedStyles] = useState({})

  const shownProducts = useMemo(() => {
    const list =
      shopCategory === '全部'
        ? [...shopProducts]
        : shopProducts.filter((p) => p.category === shopCategory)
    if (shopSort === '价格从低到高') list.sort((a, b) => a.price.cny - b.price.cny)
    if (shopSort === '价格从高到低') list.sort((a, b) => b.price.cny - a.price.cny)
    return list
  }, [shopCategory, shopSort])

  const pickStyle = (slug, name) =>
    setPickedStyles((prev) => ({ ...prev, [slug]: name }))

  return (
    <>
      <PageHead
        eyebrow="CRYPTO ECOSYSTEM"
        title="加密生态展示中心"
        lede="AeRifvX 加密生态的项目矩阵与发展历程。每个项目拥有独立的详情页面与独立的数据展示。"
        crumbs={[{ label: 'CRYPTO' }]}
      />

      {/* 数据总览 */}
      <section className="section section--tight">
        <div className="container">
          <div className="stat-row">
            <div className="stat-cell">
              <span className="stat-value">
                <CountUp to={39.76} decimals={2} prefix="¥" suffix=" 亿" duration={2000} />
              </span>
              <span className="stat-label">生态项目市值合计（{cryptoStats.statsLabel}）</span>
            </div>
            <div className="stat-cell">
              <span className="stat-value">
                <CountUp to={cryptoProjects.filter((p) => p.status === '已发布').length} duration={1200} />
              </span>
              <span className="stat-label">已发布生态项目</span>
            </div>
            <div className="stat-cell">
              <span className="stat-value">{cryptoStats.statsMethod}</span>
              <span className="stat-label">市值统计方式（{cryptoStats.statsLabel}）</span>
            </div>
          </div>

          <Reveal delay={0.1}>
            <p className="fine" style={{ marginTop: '1.5rem', maxWidth: '78ch' }}>
              ⚠ {cryptoStats.statsNote}
            </p>
          </Reveal>
        </div>
      </section>

      {/* 项目列表 */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <Reveal><span className="index-no">01 — 生态项目</span></Reveal>
            <Reveal delay={0.08}>
              <h2 className="display-l">项目矩阵</h2>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="lede">
                点击进入各项目独立详情页。未公开的项目数据（如合约地址、区块链网络）将标注「待公布」，不做虚构。
                每个项目拥有独立的状态徽章与独立数据展示。
              </p>
            </Reveal>
          </div>

          {/* 交互：按项目状态筛选 */}
          <Reveal delay={0.12}>
            <div className="filter-chips" style={{ marginBottom: '1.75rem' }} role="group" aria-label="按项目状态筛选">
              {STATUS_FILTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`chip${statusFilter === s ? ' active' : ''}`}
                  onClick={() => setStatusFilter(s)}
                  aria-pressed={statusFilter === s}
                >
                  {s}
                  <span style={{ opacity: 0.65, marginLeft: '0.45em', fontSize: '0.78rem' }}>
                    {s === '全部' ? cryptoProjects.length : cryptoProjects.filter((p) => p.status === s).length}
                  </span>
                </button>
              ))}
            </div>
          </Reveal>

          <div className="biz-grid">
            {shownProjects.map((p, i) => (
              <Reveal key={p.slug} delay={0.1 * i}>
                <GlowCard className={p.slug === 'lit' || p.slug === 'minc' ? 'crypto-featured-project' : 'crypto-project-card'} style={{ height: '100%' }}>
                  <Link to={`/crypto/${p.slug}`} className="biz-card" style={{ height: '100%' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div
                        style={{
                          width: 58,
                          height: 58,
                          borderRadius: '50%',
                          border: '1px solid rgba(143,199,255,0.4)',
                          display: 'grid',
                          placeItems: 'center',
                          fontFamily: 'var(--font-display)',
                          fontWeight: 700,
                          letterSpacing: '0.08em',
                          color: 'var(--ice-400)',
                          background: 'rgba(143,199,255,0.08)',
                          fontSize: p.logoText.length > 3 ? '0.72rem' : '0.95rem'
                        }}
                      >
                        {p.logoText}
                      </div>
                      <div>
                        <h3 style={{ marginBottom: '0.35rem' }}>{p.name}</h3>
                        <span className={`status-badge ${p.status === '已发布' ? 'live' : 'upcoming'}`}>
                          <i className="pulse-dot" aria-hidden="true" />{p.status}
                        </span>
                      </div>
                    </div>
                    <p>{p.intro.slice(0, 78)}…</p>
                    <div style={{ display: 'grid', gap: '0.55rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                        <span className="muted">{p.status === '已发布' ? '发布日期' : '发布日期状态'}</span>
                        <span className="tnum">{p.releaseDate}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                        <span className="muted">{p.status === '计划发布' ? '市值数据' : `市值（${cryptoStats.statsLabel}）`}</span>
                        <span className="tnum">{p.currentMarketCap.valueLabel}</span>
                      </div>
                      {p.marketFeed && <LiveMarketCap feed={p.marketFeed} variant="compact" />}
                    </div>
                    <span className="more">
                      项目详情 <span>→</span>
                    </span>
                  </Link>
                </GlowCard>
              </Reveal>
            ))}
          </div>

          {/* 市值增长对比（基于企业历史记录与 Q3 数据统计，非实时） */}
          <Reveal delay={0.2}>
            <div className="risk-box" style={{ marginTop: '2.75rem', background: 'rgba(143, 199, 255, 0.06)' }}>
              <h4>DATA COMPARISON · LIT 市值增长对比（非实时）</h4>
              <div style={{ display: 'grid', gap: '1.1rem', marginTop: '1.15rem' }}>
                <div
                  title="2025-12-11 发布时市值约 ¥2.76 万（企业历史记录）"
                  style={{ display: 'grid', gridTemplateColumns: 'minmax(96px, 0.22fr) minmax(0, 1fr) auto', gap: '1rem', alignItems: 'center' }}
                >
                  <span className="fine" style={{ whiteSpace: 'nowrap' }}>发布时</span>
                  <div style={{ height: 10, borderRadius: 999, background: 'rgba(143,199,255,0.12)', overflow: 'hidden' }}>
                    <div className="grow-bar" style={{ width: '46%', height: '100%', borderRadius: 999, background: 'linear-gradient(90deg, rgba(143,199,255,0.55), rgba(143,199,255,0.85))' }} />
                  </div>
                  <span className="tnum fine" style={{ whiteSpace: 'nowrap' }}>约 ¥2.76 万</span>
                </div>
                <div
                  title="Q3 数据统计下市值约 ¥39.76 亿（企业 Q3 数据统计，非实时）"
                  style={{ display: 'grid', gridTemplateColumns: 'minmax(96px, 0.22fr) minmax(0, 1fr) auto', gap: '1rem', alignItems: 'center' }}
                >
                  <span className="fine" style={{ whiteSpace: 'nowrap' }}>Q3 统计</span>
                  <div style={{ height: 10, borderRadius: 999, background: 'rgba(143,199,255,0.12)', overflow: 'hidden' }}>
                    <div className="grow-bar" style={{ width: '100%', height: '100%', borderRadius: 999, background: 'linear-gradient(90deg, rgba(143,199,255,0.75), #8fc7ff)' }} />
                  </div>
                  <span className="tnum fine" style={{ whiteSpace: 'nowrap' }}>约 ¥39.76 亿</span>
                </div>
              </div>
              <p style={{ marginTop: '1.15rem' }}>
                对比条采用对数刻度示意，仅用于直观展示量级差异。发布时数据为企业历史记录，Q3 数据为企业 Q3 统计结果（流通供应量 × 币价），均非实时行情。
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 商品价格与样式参考 */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <Reveal><span className="index-no">02 — 商品价格与样式参考</span></Reveal>
            <Reveal delay={0.08}>
              <h2 className="display-l">生态商品与参考价</h2>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="lede">
                生态周边、纪念收藏与数字硬件商品展示，支持按分类筛选、价格排序与样式切换；
                所列均为参考价格，最终以正式发售渠道公布为准。
              </p>
            </Reveal>
            <Reveal delay={0.2}>
              <div style={{ marginTop: '1.5rem' }}>
                <Btn to="/shop" variant="ghost">查看完整商品与价格参考页 →</Btn>
              </div>
            </Reveal>
          </div>

          {/* 交互工具条：分类 / 排序 / 币种 */}
          <Reveal delay={0.12}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem 2rem', alignItems: 'center', marginBottom: '1.85rem' }}>
              <div className="filter-chips" role="group" aria-label="按商品分类筛选">
                {SHOP_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`chip${shopCategory === c ? ' active' : ''}`}
                    onClick={() => setShopCategory(c)}
                    aria-pressed={shopCategory === c}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="filter-chips" role="group" aria-label="价格排序">
                {['默认', '价格从低到高', '价格从高到低'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`chip${shopSort === s ? ' active' : ''}`}
                    onClick={() => setShopSort(s)}
                    aria-pressed={shopSort === s}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <div className="filter-chips" role="group" aria-label="币种切换" style={{ marginLeft: 'auto' }}>
                {['CNY', 'USDT'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`chip${currency === c ? ' active' : ''}`}
                    onClick={() => setCurrency(c)}
                    aria-pressed={currency === c}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </Reveal>

          {/* 商品卡片 */}
          <div className="biz-grid">
            {shownProducts.map((item, i) => {
              const picked = pickedStyles[item.slug] || item.styles[0]?.name
              const pickedStyle = item.styles.find((s) => s.name === picked) || item.styles[0]
              return (
                <Reveal key={item.slug} delay={0.08 * i}>
                  <GlowCard style={{ height: '100%' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.95rem' }}>
                        <div
                          aria-hidden="true"
                          style={{
                            width: 52,
                            height: 52,
                            borderRadius: 14,
                            border: '1px solid rgba(143,199,255,0.35)',
                            background: pickedStyle ? pickedStyle.hex : 'rgba(143,199,255,0.1)',
                            transition: 'background 0.45s var(--ease-out)'
                          }}
                        />
                        <div>
                          <h3 style={{ marginBottom: '0.35rem' }}>{item.name}</h3>
                          <span className="eyebrow eyebrow--plain" style={{ fontSize: '0.7rem' }}>{item.badge}</span>
                        </div>
                      </div>
                      <span className={`status-badge ${item.status === '在售' ? 'live' : 'upcoming'}`}>
                        <i className="pulse-dot" aria-hidden="true" />{item.status}
                      </span>
                    </div>

                    <p style={{ marginTop: '1.05rem' }}>{item.desc}</p>
                    <p className="fine" style={{ marginTop: '0.55rem' }}>{item.spec}</p>

                    {/* 交互：样式切换 */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '1.05rem' }}>
                      <span className="fine" style={{ whiteSpace: 'nowrap' }}>样式</span>
                      <div style={{ display: 'flex', gap: '0.55rem' }} role="group" aria-label={`${item.name} 样式选择`}>
                        {item.styles.map((s) => {
                          const active = s.name === picked
                          return (
                            <button
                              key={s.name}
                              type="button"
                              onClick={() => pickStyle(item.slug, s.name)}
                              aria-pressed={active}
                              title={s.name}
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                cursor: 'pointer',
                                background: s.hex,
                                border: active ? '2px solid var(--ice-400)' : '1px solid rgba(143,199,255,0.3)',
                                outline: active ? '2px solid rgba(143,199,255,0.25)' : 'none',
                                outlineOffset: 2,
                                transition: 'all 0.35s var(--ease-out)'
                              }}
                            />
                          )
                        })}
                      </div>
                      <span className="fine" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>{picked}</span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        marginTop: '1.15rem',
                        paddingTop: '1.05rem',
                        borderTop: '1px solid var(--hairline-dark)'
                      }}
                    >
                      <span className="fine">参考价格</span>
                      <span className="tnum" style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.28rem' }}>
                        {currency === 'CNY'
                          ? `¥${item.price.cny.toLocaleString('zh-CN')}`
                          : `≈ ${item.price.usdt} USDT`}
                      </span>
                    </div>
                    <p className="fine" style={{ marginTop: '0.55rem' }}>
                      {currency === 'CNY'
                        ? `≈ ${item.price.usdt} USDT · 参考价格，实际以发售渠道为准`
                        : `≈ ¥${item.price.cny.toLocaleString('zh-CN')} · 参考价格，实际以发售渠道为准`}
                    </p>
                  </GlowCard>
                </Reveal>
              )
            })}
          </div>

          {/* 样式参考 */}
          <Reveal delay={0.16}>
            <div style={{ marginTop: '3.25rem' }}>
              <span className="index-no">STYLE GUIDE · 样式参考</span>
              <h3 className="display-m" style={{ marginTop: '0.85rem' }}>商品与周边的设计语言</h3>
              <p className="fine" style={{ marginTop: '0.65rem', maxWidth: '78ch' }}>
                以下为商品与周边的配色与设计风格参考，色值为屏幕近似显示，实物颜色以最终成品为准。
              </p>
              <div className="biz-grid" style={{ marginTop: '1.65rem' }}>
                {shopStyleRefs.map((ref, i) => (
                  <Reveal key={ref.key} delay={0.07 * i}>
                    <GlowCard className="biz-card" style={{ height: '100%' }}>
                      <div style={{ display: 'flex', gap: '0.55rem', marginBottom: '1.05rem' }}>
                        {ref.colors.map((c) => (
                          <span
                            key={c}
                            title={c}
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 10,
                              background: c,
                              border: '1px solid rgba(143,199,255,0.28)'
                            }}
                          />
                        ))}
                      </div>
                      <h3>{ref.name}</h3>
                      <p>{ref.desc}</p>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', marginTop: '0.85rem' }}>
                        <span className="fine">适用：{ref.usage}</span>
                        <span className="fine tnum">{ref.colors.join(' · ')}</span>
                      </div>
                    </GlowCard>
                  </Reveal>
                ))}
              </div>
            </div>
          </Reveal>

          {/* 服务参考价 */}
          <Reveal delay={0.2}>
            <div style={{ marginTop: '3.25rem' }}>
              <span className="index-no">SERVICE PRICE · 服务参考价</span>
              <h3 className="display-m" style={{ marginTop: '0.85rem' }}>技术服务参考价目</h3>
              <p className="fine" style={{ marginTop: '0.65rem', maxWidth: '78ch' }}>
                以下为四大技术服务的参考价格区间，非正式报价；具体费用根据项目范围、技术难度与工期综合评估。
              </p>
              <div style={{ display: 'grid', gap: '1px', background: 'var(--hairline-dark)', borderBlock: '1px solid var(--hairline-dark)', marginTop: '1.65rem' }}>
                {servicePriceRefs.map((s, i) => (
                  <Reveal key={s.slug} delay={0.07 * i}>
                    <div
                      style={{
                        background: 'var(--bg-dark)',
                        padding: 'clamp(1.45rem, 2.6vw, 2.15rem) clamp(1.15rem, 2.5vw, 2rem)',
                        display: 'grid',
                        gridTemplateColumns: 'minmax(150px, 0.3fr) minmax(0, 1fr) auto',
                        gap: '1.5rem',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <div className="eyebrow eyebrow--plain">{s.nameEn}</div>
                        <h4 style={{ marginTop: '0.5rem', fontWeight: 600 }}>{s.name}</h4>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
                        {s.includes.map((it) => (
                          <span
                            key={it}
                            style={{
                              padding: '0.38em 0.95em',
                              borderRadius: '999px',
                              border: '1px solid rgba(143, 199, 255, 0.22)',
                              color: 'var(--ice-300)',
                              fontSize: '0.8rem',
                              letterSpacing: '0.05em',
                              background: 'rgba(143, 199, 255, 0.06)'
                            }}
                          >
                            {it}
                          </span>
                        ))}
                        <span className="fine" style={{ width: '100%' }}>{s.note}</span>
                      </div>
                      <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div className="tnum" style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.35rem' }}>
                          {s.priceLabel}
                        </div>
                        <div className="fine">/ {s.unit} · 参考价</div>
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 常见问题 */}
      <section className="section section--tight">
        <div className="container">
          <div className="section-head">
            <Reveal><span className="index-no">03 — 常见问题</span></Reveal>
            <Reveal delay={0.08}>
              <h2 className="display-m">关于数据统计与风险</h2>
            </Reveal>
          </div>
          <Reveal delay={0.14}>
            <Accordion items={cryptoFaq} />
          </Reveal>
        </div>
      </section>

      {/* 风险提示 */}
      <section className="section section--tight">
        <div className="container">
          <Reveal>
            <div className="risk-box">
              <h4>RISK DISCLAIMER · 风险提示</h4>
              <p>
                加密资产具有高波动性与高风险性，历史数据不代表未来表现。本站所载市值数据为企业 Q3 数据统计结果
                （流通供应量 × 币价），不代表实时行情。本页面不构成任何投资建议或收益承诺，
                请根据自身情况独立判断并自行承担投资风险。
              </p>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
