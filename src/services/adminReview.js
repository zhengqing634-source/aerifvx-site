const datedProducts = new Set(['zzz_season', 'genshin_season', 'yihuan_version', 'silvercity_version'])

export function reviewSnapshot(orders, dates) {
  const items = []
  let missingDates = 0
  for (const order of orders) {
    const { id, product_id, payment_reference, amount_cents } = order
    if (order.payment_status !== 'pending' || order.payment_review_status !== 'pending' ||
        !payment_reference?.trim() || order.archived_at) continue
    const item = { id, product_id, payment_reference, amount_cents }
    if (datedProducts.has(product_id)) {
      const end = Date.parse(dates[id] + 'T23:59:59')
      if (!Number.isFinite(end) || end <= Date.now()) {
        missingDates++
        continue
      }
      item.expires_at = new Date(end).toISOString()
    }
    items.push(item)
  }
  return { items, missingDates }
}

// Collect a stable set of IDs for the confirmation dialog. Only this set may be submitted.
export async function allPages(request, key) {
  const rows = new Map()
  let offset = 0
  for (;;) {
    const page = await request(offset)
    const entries = page[key] || []
    const previous = rows.size
    for (const entry of entries) rows.set(entry.id, entry)
    if (!page.has_more) return { [key]: [...rows.values()] }
    if (previous === rows.size) throw new Error('列表分页未能继续，请刷新后重试。')
    offset += entries.length
  }
}

// Send bounded batches and apply only IDs explicitly returned by the server.
// A lost response is ambiguous. Stop there and let the operator refresh, never replay.
export async function processGroups(items, size, send, onSuccess, field = 'processed_ids') {
  let count = 0
  for (let offset = 0; offset < items.length; offset += size) {
    const group = items.slice(offset, offset + size)
    const result = await send(group)
    const allowed = new Set(group.map(item => item.id))
    if (!Array.isArray(result[field]) || result[field].some(id => !allowed.has(id))) {
      throw new Error('服务返回的处理结果不完整。')
    }
    const ids = new Set(result[field])
    if (ids.size) onSuccess(ids)
    count += ids.size
  }
  return count
}

export function withoutIds(fields, ids) {
  return Object.fromEntries(Object.entries(fields).filter(([id]) => !ids.has(id)))
}
