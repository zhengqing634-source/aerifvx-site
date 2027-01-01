import { useState } from 'react'
import { apkAccept, isApk } from '../services/projectFiles'
import './productPicker.css'

export default function ProductPicker({products, ids, onChange, disabled}) {
  const [term, setTerm] = useState('')
  const choices = [...new Map(products.filter(p => p.active !== false).map(p => [p.product_id, p])).values()]
  const filtered = choices.filter(p => [p.game, p.product_name, p.product_id].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
  const toggle = (id, checked) => onChange(checked ? [...new Set([...ids, id])] : ids.filter(v => v !== id))
  return <fieldset className="arx-products-pick" disabled={disabled}>
    <legend>关联商品 · 已选 {ids.length} / {choices.length}</legend>
    <div className="arx-pick-tools">
      <input type="search" className="store-input" value={term} placeholder="搜索商品名称或编号" aria-label="搜索关联商品" onChange={e => setTerm(e.target.value)} />
      <button type="button" disabled={!filtered.length} onClick={() => onChange([...new Set([...ids, ...filtered.map(p => p.product_id)])])}>{term.trim() ? '全选结果' : '全选'}</button>
      <button type="button" disabled={!ids.length} onClick={() => onChange([])}>清空</button>
    </div>
    <div className="arx-pick-options">
      {filtered.map(p => <label key={p.product_id} data-checked={ids.includes(p.product_id)}>
        <input type="checkbox" checked={ids.includes(p.product_id)} onChange={e => toggle(p.product_id, e.target.checked)} />
        <span>{p.game} · {p.product_name}<small>{p.product_id}</small></span>
      </label>)}
      {!filtered.length && <span>{choices.length ? '没有匹配的商品' : '暂无已上架商品'}</span>}
    </div>
  </fieldset>
}

export function RuntimePicker({files, onChange, disabled, count}) {
  function add(input, apkOnly) {
    const incoming = Array.from(input.files || [])
    input.value = ''
    const next = [...files]
    for (const file of incoming) {
      if (apkOnly && !isApk(file)) continue
      if (!next.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) next.push(file)
    }
    onChange(next)
  }
  const size = files.reduce((n, f) => n + f.size, 0)
  return <fieldset className="arx-runtime-pick" disabled={disabled}>
    <legend>运行文件 · 已选 {files.length} 个</legend>
    <div className="arx-pick-inputs">
      <label>选择 APK<input type="file" multiple accept={apkAccept} onChange={e => add(e.target, true)} /></label>
      <label>选择任意文件<input type="file" multiple onChange={e => add(e.target, false)} /></label>
    </div>
    <small>每批最多 20 个，单个最大 200 MB，合计不超过 500 MB。每个商品独立保存一份。</small>
    {files.length > 0 && <div className="arx-file-choices">
      {files.map((file,i) => <div key={i}><span>{file.name}</span><button type="button" aria-label={'移除 ' + file.name} onClick={() => onChange(files.filter((_,j) => j !== i))}>移除</button></div>)}
      <small>本次关联 {count * files.length} 份运行文件，约 {(size * count / 1048576).toFixed(2)} MB</small>
    </div>}
  </fieldset>
}

export function UploadFeedback({message, failures}) {
  return <div className="arx-file-status" role="status" aria-live="polite">
    {message}{failures.length > 0 && <details open><summary>以下项目未完成</summary>{failures.map((f,i) => <p key={i}>{f}</p>)}</details>}
  </div>
}
