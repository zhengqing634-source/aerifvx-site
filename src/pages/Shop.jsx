import React, { useMemo, useState } from 'react'
import useSEO from '../hooks/useSEO'
import PageHead from '../components/PageHead'
import Reveal from '../components/Reveal'
import GlowCard from '../components/GlowCard'
import Btn from '../components/Btn'
import {
  shopProducts,
  shopStyleRefs,
  servicePriceRefs
} from '../data/siteData'

/** 商品分类筛选项 */
const CATEGORIES = ['全部', ...Array.from(new Set(shopProducts.map((p) => p.category)))]
/** 排序方式 */
const SORTS = ['默认', '价格从低到高', '价格从高到低']

export default function Shop() {
  useSEO({
    title: '商品与价格参考',
    description:
      'AeRifvX 生态商品与价格参考：生态周边、纪念收藏与数字硬件商品的参考价格、可选样式与技术服务参考价目。所有价格均为参考价格。'
  })

  const [category, setCategory] = useState('全部')
  const [sort, setSort] = useState('默认')
  const [currency, setCurrency] = useState('CNY')
  const [pickedStyles, setPickedStyles] = useState({})

  const shown = useMemo(() => {
    const list =
      category === '全部' ? [...shopProducts] : shopProducts.filter((p) => p.category === category)
    if (sort === '价格从低到高') list.sort((a, b) => a.price.cny - b.price.cny)
    if (sort === '价格从高到低') list.sort((a, b) => b.price.cny - a.price.cny)
    return list
  }, [category, sort])

  const pickStyle = (slug, name) => setPickedStyles((prev) => ({ ...prev, [slug]: name }))

  return (
    <>
      <PageHead
        eyebrow="SHOP & PRICE REFERENCE"
        title="商品与价格参考"
        lede="生态商品目录、参考价格与样式参考，以及四大技术服务参考价目。支持分类筛选、价格排序、币种切换与样式预览。"
        crumbs={[{ label: 'SHOP' }]}
      />

      {/* 商品目录 */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <Reveal><span className="index-no">01 — 商品目录</span></Reveal>
            <Reveal delay={0.08}>
              <h2 className="display-l">生态商品与参考价</h2>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="lede">
                共 {shopProducts.length} 件商品，覆盖生态周边、纪念收藏与数字硬件。
                所列均为参考价格，最终价格以正式发售渠道公布为准。
              </p>
            </Reveal>
          </div>

          {/* 交互工具条 */}
          <Reveal delay={0.12}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem 2rem', alignItems: 'center', marginBottom: '1.85rem' }}>
              <div className="filter-chips" role="group" aria-label="按商品分类筛选">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`chip${category === c ? ' active' : ''}`}
                    onClick={() => setCategory(c)}
                    aria-pressed={category === c}
                  >
                    {c}
                    <span style={{ opacity: 0.65, marginLeft: '0.45em', fontSize: '0.78rem' }}>
                      {c === '全部' ? shopProducts.length : shopProducts.filter((p) => p.category === c).length}
                    </span>
                  </button>
                ))}
              </div>
              <div className="filter-chips" role="group" aria-label="价格排序">
                {SORTS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`chip${sort === s ? ' active' : ''}`}
                    onClick={() => setSort(s)}
                    aria-pressed={sort === s}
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
            {shown.map((item, i) => {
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

          {/* 价格说明 */}
          <Reveal delay={0.2}>
            <div className="risk-box" style={{ marginTop: '2.75rem', background: 'rgba(143, 199, 255, 0.06)' }}>
              <h4>PRICE NOTICE · 价格说明</h4>
              <p>
                本页所有商品价格与服务价格均为「参考价格」，用于展示商品定位与预算区间，不构成任何报价承诺；
                实际成交价格以正式发售渠道公布的价格与正式报价单为准。USDT 金额为按参考汇率的近似换算值，仅供参照。
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 样式参考 */}
      <section className="section theme-light">
        <div className="container">
          <div className="section-head">
            <Reveal><span className="index-no">02 — 样式参考</span></Reveal>
            <Reveal delay={0.08}>
              <h2 className="display-l">商品与周边的设计语言</h2>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="lede">四套配色与设计风格参考，色值为屏幕近似显示，实物颜色以最终成品为准。</p>
            </Reveal>
          </div>
          <div className="biz-grid">
            {shopStyleRefs.map((ref, i) => (
              <Reveal key={ref.key} delay={0.07 * i}>
                <GlowCard className="biz-card" style={{ height: '100%' }}>
                  <div style={{ display: 'flex', gap: '0.55rem', marginBottom: '1.05rem' }}>
                    {ref.colors.map((c) => (
                      <span
                        key={c}
                        title={c}
                        style={{ width: 34, height: 34, borderRadius: 10, background: c, border: '1px solid rgba(143,199,255,0.28)' }}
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
      </section>

      {/* 服务参考价 */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <Reveal><span className="index-no">03 — 服务参考价</span></Reveal>
            <Reveal delay={0.08}>
              <h2 className="display-l">技术服务参考价目</h2>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="lede">
                四大技术服务的参考价格区间（非正式报价）。具体费用根据项目范围、技术难度与工期综合评估，
                需求评估阶段会提供清晰的报价明细。
              </p>
            </Reveal>
          </div>
          <div style={{ display: 'grid', gap: '1px', background: 'var(--hairline-dark)', borderBlock: '1px solid var(--hairline-dark)' }}>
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

          <Reveal delay={0.2}>
            <div style={{ marginTop: '2.75rem', display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
              <Btn to="/contact" variant="primary">咨询购买与合作</Btn>
              <Btn to="/crypto" variant="ghost">返回加密生态</Btn>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
