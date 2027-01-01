export const apkAccept = '.apk,application/vnd.android.package-archive'
export const isApk = file => /\.apk$/i.test(file.name)
export const uploadMime = file => isApk(file) ? 'application/vnd.android.package-archive' : file.type || 'application/octet-stream'
export const activeFiles = files => (files || []).filter(f => ['active', 'pending_sdk'].includes(f.status))

export function validateBatch(files, productIds, source) {
  if (!productIds.length) return '请至少选择一个关联商品。'
  if (!files.length) return '请选择 APK 或其他运行文件。'
  if (files.length > 20) return '每批最多选择 20 个运行文件。'
  if (source && !/\.zip$/i.test(source.name)) return '源码必须为 ZIP 格式。'
  const items = source ? [...files, source] : files
  if (items.some(f => !f.name.trim() || f.name.length > 180 || f.size < 1 || f.size > 200 * 1048576)) return '文件名最多 180 个字符，每个文件须为 1 字节至 200 MB。'
  if (items.reduce((total, f) => total + f.size, 0) > 500 * 1048576) return '所选文件总量不能超过 500 MB，请分批上传。'
  return ''
}

export async function putProjectFile(base, key, session, folder, file) {
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'project-file'
  const path = session.user.id + '/' + folder + '/' + crypto.randomUUID() + '-' + safe
  const res = await fetch(base + '/storage/v1/object/store-project-files/' + path, {
    method: 'POST', body: file,
    headers: { apikey: key, Authorization: 'Bearer ' + session.access_token, 'Content-Type': uploadMime(file), 'x-upsert': 'false', 'cache-control': '3600' }
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.message || data.error || '文件上传失败。')
  }
  return path
}

// Independent object keys let one product be removed without invalidating another.
// Sequential transfers bound memory on phones. Preserve successful associations on errors.
export async function runFileBatch({ ids, files, prepare, register, progress }) {
  const selected = [...new Set(ids)]
  const total = selected.length * files.length
  const results = [], failures = []
  let done = 0
  for (const id of selected) {
    try {
      if (prepare) await prepare(id)
    } catch (error) {
      failures.push(id + ' · 源码处理失败，跳过此商品。' + error.message)
      done += files.length
      continue
    }
    for (const file of files) {
      progress('上传 ' + (++done) + ' / ' + total + ' · ' + id + ' · ' + file.name)
      try {
        results.push(await register(id, file))
      } catch (error) {
        failures.push(id + ' · ' + file.name + ' · ' + (error.message || '上传失败'))
      }
    }
  }
  const ready = results.filter(f => f?.status === 'active').length
  const message = '已关联 ' + results.length + ' / ' + total + ' 份，其中 ' + ready + ' 份可按订单下载，' + (results.length - ready) + ' 份待适配。'
  return { results, failures, message }
}