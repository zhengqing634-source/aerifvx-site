import useAnnouncements from '../hooks/useAnnouncements'
import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import useSEO from '../hooks/useSEO'
import PageHead from '../components/PageHead'
import Reveal from '../components/Reveal'
import GlowCard from '../components/GlowCard'
import Icon from '../components/Icon'
import { company, services, cryptoProjects, otherProducts, web4 } from '../data/siteData'

const buildSearchItems = announcements => [
  { title: '企业介绍', category: '企业信息', description: company.intro, to: '/about', keywords: '公司 品牌 成立 愿景 业务' },
  { title: '联系我们', category: '企业信息', description: '商务合作、技术服务咨询与项目合作联系方式。', to: '/contact', keywords: '邮箱 合作 联系 商务' },
  { title: '隐私与安全中心', category: '企业信息', description: '了解网站数据处理、商城订单、商家账户、第三方服务与安全注意事项。', to: '/privacy', keywords: '隐私 安全 数据 个人信息 删除 请求' },
  { title: '核心团队', category: '企业信息', description: '了解 AeRifvX 核心团队与职责分工。', to: '/team', keywords: '团队 人员 负责人' },
  { title: '游戏商城', category: '产品入口', description: '浏览游戏工具与数字商品服务。', to: '/game-store', keywords: '商城 商品 订单 下载' },
  { title: '商品与价格参考', category: '产品入口', description: '查看生态商品、样式与技术服务参考价目。', to: '/shop', keywords: '价格 商品 参考' },
  { title: 'Web4 技术中心', category: '技术研究', description: web4.hero + '。' + web4.pillars.map(item => item.desc).join(' '), to: '/web4', keywords: '区块链 网络架构 数字身份 跨链 智能体' },
  ...services.map(item => ({
    title: item.name,
    category: '技术服务',
    description: item.lead + ' ' + item.intro,
    to: '/services/' + item.slug,
    keywords: item.capabilities.join(' ')
  })),
  ...cryptoProjects.map(item => ({
    title: item.name + ' · ' + item.tagline,
    category: '加密生态',
    description: item.intro + ' ' + item.status + ' ' + item.network,
    to: '/crypto/' + item.slug,
    keywords: item.contractAddress || ''
  })),
  ...announcements.map(item => ({
    title: item.title,
    category: item.category,
    description: item.summary + ' ' + item.body.join(' '),
    to: '/news/' + item.id,
    keywords: item.date
  })),
  ...otherProducts.map(item => ({
    title: item.name,
    category: '其他产品',
    description: item.desc,
    href: item.url,
    keywords: item.badge
  }))
]

const suggestions = ['LIT', 'MINC', 'AI 视频制作', '网站开发', 'Web4', '合作申请']

export default function Search() {
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('全部')

  useSEO({
    title: '站内搜索',
    description: '搜索 AeRifvX 官网的企业信息、加密生态项目、技术服务、产品入口与官方公告。'
  })

  const announcements = useAnnouncements()
  const searchItems = useMemo(() => buildSearchItems(announcements), [announcements])
  const categories = useMemo(() => ['全部', ...new Set(searchItems.map(item => item.category))], [searchItems])
  const results = useMemo(() => {
    const terms = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean)
    if (!terms.length) return []
    return searchItems.filter(item => {
      if (activeCategory !== '全部' && item.category !== activeCategory) return false
      const haystack = [item.title, item.category, item.description, item.keywords].join(' ').toLocaleLowerCase()
      return terms.every(term => haystack.includes(term))
    })
  }, [query, activeCategory, searchItems])

  return (
    <>
      <PageHead
        eyebrow="SITE SEARCH"
        title="搜索 AeRifvX"
        lede="快速查找企业信息、生态项目、技术服务、产品入口与官方公告。"
        crumbs={[{ label: 'SEARCH' }]}
      />

      <section className="section">
        <div className="container" style={{ maxWidth: '1040px' }}>
          <Reveal>
            <form onSubmit={event => event.preventDefault()} role="search" aria-label="站内搜索">
              <label htmlFor="site-search-input" className="fine" style={{ display: 'block', marginBottom: '0.75rem' }}>输入关键词</label>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'stretch', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 260px', position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '1rem', top: '1.1rem', pointerEvents: 'none' }}><Icon name="search" size={19} /></span>
                  <input
                    id="site-search-input"
                    type="search"
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                    placeholder="搜索项目、服务、公告或关键词…"
                    autoComplete="off"
                    style={{ width: '100%', minHeight: '54px', padding: '0.9rem 1rem 0.9rem 2.8rem', borderRadius: 'var(--radius)', border: '1px solid var(--hairline-dark)', background: 'var(--ink-850)', color: 'var(--text-on-dark)' }}
                  />
                </div>
                <button type="button" className="btn btn--ghost" onClick={() => { setQuery(''); setActiveCategory('全部') }}>清空</button>
              </div>
            </form>
          </Reveal>

          <Reveal delay={0.08}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center', marginTop: '1.25rem' }}>
              <span className="fine" style={{ marginRight: '0.25rem' }}>热门：</span>
              {suggestions.map(item => (
                <button key={item} type="button" className="copy-btn" onClick={() => { setQuery(item); setActiveCategory('全部') }}>{item}</button>
              ))}
            </div>
          </Reveal>

          <Reveal delay={0.12}>
            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', marginTop: '2rem', paddingBottom: '1rem', borderBottom: '1px solid var(--hairline-dark)' }} aria-label="搜索分类">
              {categories.map(category => (
                <button
                  key={category}
                  type="button"
                  className={activeCategory === category ? 'btn btn--primary' : 'btn btn--ghost'}
                  style={{ padding: '0.55rem 0.9rem', fontSize: '0.82rem' }}
                  aria-pressed={activeCategory === category}
                  onClick={() => setActiveCategory(category)}
                >{category}</button>
              ))}
            </div>
          </Reveal>

          <div style={{ marginTop: '1.5rem' }} aria-live="polite">
            {!query.trim() ? (
              <div className="section-head">
                <span className="index-no">DISCOVER</span>
                <h2 className="display-s">从这里开始探索</h2>
                <p className="muted">输入关键词即可检索本站公开内容。搜索在当前设备本地完成，不会将关键词发送到服务器。</p>
              </div>
            ) : results.length ? (
              <>
                <p className="fine" style={{ marginBottom: '1rem' }}>找到 {results.length} 条相关内容</p>
                <div style={{ display: 'grid', gap: '0.85rem' }}>
                  {results.map((item, index) => {
                    const content = (
                      <GlowCard key={item.title + index} style={{ padding: '1.35rem 1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'flex-start' }}>
                          <div style={{ minWidth: 0 }}>
                            <span className="fine">{item.category}</span>
                            <h3 className="display-s" style={{ fontSize: '1.15rem', margin: '0.45rem 0' }}>{item.title}</h3>
                            <p className="muted" style={{ fontSize: '0.92rem', lineHeight: 1.75 }}>{item.description}</p>
                          </div>
                          <span aria-hidden="true" style={{ color: 'var(--ice-400)', fontSize: '1.3rem' }}>↗</span>
                        </div>
                      </GlowCard>
                    )
                    return item.href
                      ? <a key={item.title + index} href={item.href} target="_blank" rel="noopener noreferrer" style={{ display: 'block' }}>{content}</a>
                      : <Link key={item.title + index} to={item.to} style={{ display: 'block' }}>{content}</Link>
                  })}
                </div>
              </>
            ) : (
              <div className="section-head">
                <span className="index-no">NO RESULTS</span>
                <h2 className="display-s">暂未找到匹配内容</h2>
                <p className="muted">试试更短的关键词，或切换到“全部”分类。</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
