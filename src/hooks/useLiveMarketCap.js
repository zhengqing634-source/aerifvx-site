/**
 * useLiveMarketCap — 按合约地址实时监控代币市值
 * ---------------------------------------------------------------
 * 数据源（按顺序回退，均无需 API Key，浏览器可直接请求）：
 *   1. CoinGecko 合约接口（原生提供 USD / CNY 市值与价格）
 *   2. DexScreener 交易对接口（USD 市值与价格，CNY 按参考汇率换算）
 *
 * 刷新策略：挂载时立即获取一次，此后每 1 小时自动更新（feed.refreshMs）。
 * 缓存策略：最近一次成功数据写入 localStorage；接口失败时展示缓存并标注。
 * 订阅策略：同一 feed 的多个组件共享一份数据与一个定时器，避免重复请求。
 */
import { useEffect, useState } from 'react'

const DEFAULT_REFRESH_MS = 60 * 60 * 1000 // 1 小时
const CACHE_PREFIX = 'aerifvx:mcap:'
const FETCH_TIMEOUT_MS = 12000

/* ---------- 工具 ---------- */

function cacheKey(feed) {
  return `${CACHE_PREFIX}${feed.chainId}:${String(feed.contractAddress).toLowerCase()}`
}

function readCache(feed) {
  try {
    const raw = localStorage.getItem(cacheKey(feed))
    if (!raw) return null
    const data = JSON.parse(raw)
    return data && typeof data.marketCapUsd === 'number' ? data : null
  } catch {
    return null
  }
}

function writeCache(feed, data) {
  try {
    localStorage.setItem(cacheKey(feed), JSON.stringify(data))
  } catch {
    /* 隐私模式等场景下忽略 */
  }
}

async function fetchJson(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

function formatTs(ms) {
  if (!ms) return '—'
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/* ---------- 数据源 ---------- */

/** CoinGecko：按合约地址查询（原生 CNY 数据） */
async function fromCoinGecko(feed) {
  const url = `https://api.coingecko.com/api/v3/coins/${feed.chainId}/contract/${feed.contractAddress}`
  const json = await fetchJson(url)
  const md = json && json.market_data
  if (!md || !md.market_cap || !md.market_cap.usd) throw new Error('CoinGecko: no market_cap')
  return {
    symbol: (json.symbol || feed.symbol || '').toUpperCase(),
    marketCapUsd: md.market_cap.usd,
    marketCapCny: md.market_cap.cny ?? null,
    priceUsd: md.current_price?.usd ?? null,
    priceCny: md.current_price?.cny ?? null,
    source: 'CoinGecko',
    sourceUrl: `https://www.coingecko.com/zh/${feed.chainId === 'ethereum' ? 'coins/ethereum/contract' : 'coins'}/${feed.contractAddress}`,
    updatedAt: md.last_updated ? Date.parse(md.last_updated) : Date.now(),
    cnyApprox: false
  }
}

/** DexScreener：按合约地址取流动性最好的交易对（USD 数据） */
async function fromDexScreener(feed) {
  const url = `https://api.dexscreener.com/latest/dex/tokens/${feed.contractAddress}`
  const json = await fetchJson(url)
  const pairs = (json && json.pairs ? json.pairs : []).filter(
    (p) => !feed.chainId || p.chainId === feed.chainId
  )
  if (!pairs.length) throw new Error('DexScreener: no pair')
  const best = pairs.reduce((a, b) =>
    (b.liquidity?.usd ?? 0) > (a.liquidity?.usd ?? 0) ? b : a
  )
  const marketCapUsd = best.marketCap ?? best.fdv
  if (typeof marketCapUsd !== 'number') throw new Error('DexScreener: no marketCap')
  const rate = feed.usdToCny ?? null
  return {
    symbol: (best.baseToken?.symbol || feed.symbol || '').toUpperCase(),
    marketCapUsd,
    marketCapCny: rate ? marketCapUsd * rate : null,
    priceUsd: best.priceUsd ? Number(best.priceUsd) : null,
    priceCny: best.priceUsd && rate ? Number(best.priceUsd) * rate : null,
    source: 'DexScreener',
    sourceUrl: best.url || `https://dexscreener.com/${feed.chainId}/${feed.contractAddress}`,
    updatedAt: Date.now(),
    cnyApprox: !!rate
  }
}

const PROVIDERS = [fromCoinGecko, fromDexScreener]

/* ---------- 共享 Store（每个 feed 一份） ---------- */

const stores = new Map()

function getStore(feed) {
  const key = cacheKey(feed)
  if (stores.has(key)) return stores.get(key)
  const store = {
    feed,
    data: readCache(feed)
      ? { ...readCache(feed), status: 'cached' }
      : { status: 'loading' },
    subscribers: new Set(),
    timer: null,
    refreshing: false
  }
  store.emit = () => {
    store.subscribers.forEach((fn) => fn({ ...store.data }))
  }
  store.refresh = async () => {
    if (store.refreshing) return
    store.refreshing = true
    try {
      let next = null
      let lastErr = null
      for (const provider of PROVIDERS) {
        try {
          next = await provider(feed)
          break
        } catch (err) {
          lastErr = err
        }
      }
      if (next) {
        store.data = { ...next, status: 'live' }
        writeCache(feed, next)
      } else {
        const cached = readCache(feed)
        store.data = cached
          ? { ...cached, status: 'cached', fetchError: String(lastErr || '') }
          : { status: 'error', fetchError: String(lastErr || '') }
      }
    } catch (err) {
      store.data = { status: 'error', fetchError: String(err) }
    } finally {
      store.refreshing = false
      store.emit()
    }
  }
  stores.set(key, store)
  return store
}

/**
 * 订阅某个代币的实时市值。
 * @param {{symbol:string, chainId:string, contractAddress:string, refreshMs?:number, usdToCny?:number}} feed
 * @returns {{status:string, marketCapUsd?:number, marketCapCny?:number, priceUsd?:number,
 *            priceCny?:number, symbol?:string, source?:string, sourceUrl?:string,
 *            updatedAt?:number, cnyApprox?:boolean, refresh:Function, lastUpdatedLabel:string}}
 */
export default function useLiveMarketCap(feed) {
  const store = feed ? getStore(feed) : null
  const [data, setData] = useState(store ? store.data : { status: 'error' })

  useEffect(() => {
    if (!store) return undefined
    const onUpdate = (d) => setData(d)
    store.subscribers.add(onUpdate)
    setData({ ...store.data })
    // 首个订阅者：立即刷新并启动 1 小时定时器
    if (store.subscribers.size === 1) {
      store.refresh()
      const ms = feed.refreshMs || DEFAULT_REFRESH_MS
      store.timer = setInterval(() => store.refresh(), ms)
    }
    return () => {
      store.subscribers.delete(onUpdate)
      if (store.subscribers.size === 0 && store.timer) {
        clearInterval(store.timer)
        store.timer = null
      }
    }
  }, [store])

  return {
    ...data,
    refresh: store ? store.refresh : () => {},
    lastUpdatedLabel: formatTs(data.updatedAt)
  }
}

export { DEFAULT_REFRESH_MS, formatTs, fromCoinGecko, fromDexScreener }
