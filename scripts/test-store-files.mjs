import assert from 'node:assert/strict'
import { apkContainer, deleteProjectFile, flushFileCleanup } from '../supabase/functions/_shared/projectFiles.ts'
import { holidayWindow, newYearNotice } from '../src/services/newYear.js'
import { validateBatch, runFileBatch, activeFiles, uploadMime } from '../src/services/projectFiles.js'

for (const year of [2027, 2028, 2029, 2032]) {
  const start = Date.parse(year + '-01-01T00:00:00+08:00')
  const end = Date.parse(year + '-01-05T00:00:00+08:00')
  assert.deepEqual(holidayWindow(start - 1), {year:null, next:start})
  assert.deepEqual(holidayWindow(start), {year, next:end})
  assert.equal(holidayWindow(end - 1).year, year)
  assert.equal(holidayWindow(end).year, null)
  assert.equal(newYearNotice(year).id, 'new-year-' + year)
}

const file = {name:'release.APK', size:2048, type:'application/octet-stream'}
assert.equal(uploadMime(file), 'application/vnd.android.package-archive')
assert.equal(validateBatch([file], ['p']), '')
assert.ok(validateBatch([file], []))
assert.ok(validateBatch(Array(21).fill(file), ['p']))
assert.ok(validateBatch([{...file, size:209715201}], ['p']))
assert.ok(validateBatch(Array(3).fill({...file,size:209715200}), ['p']))
const result = await runFileBatch({ids:['day','day','month','year'],files:[file],progress() {},
  register(id) {
    if (id==='month') throw new Error('offline')
    return {id, status:'active'}
  }
})
assert.deepEqual(result.results.map(r=>r.id), ['day','year'])
assert.match(result.failures[0], /month/)
assert.equal(activeFiles([...result.results,{status:'deleted'}]).length, 2)
assert.equal(await apkContainer(1024, async (a,b) => new Uint8Array(b-a)), false)

let objects=['a','b'], fail=true
const client={
  rpc(name, args) {
    assert.equal(name,'purge_store_project_file')
    assert.deepEqual(args,{p_file_id:'file', p_merchant_id:'merchant'})
    return {data:{removed:true, source_removed:false}}
  },
  from(name) {
    assert.equal(name,'store_file_cleanup_queue')
    return {
      select(){return this}, order(){return this},
      limit(){return {data:objects.map(storage_path=>({storage_path}))}},
      delete(){return this}, in(col,values) {
        assert.equal(col,'storage_path')
        objects=objects.filter(p=>!values.includes(p))
        return {}
      }
    }
  },
  storage:{from(bucket){
    assert.equal(bucket,'store-project-files')
    return {remove(paths) {
      assert.deepEqual(paths, objects)
      return {error:fail}
    }}
  }}
}
assert.equal((await deleteProjectFile(client,'file','merchant')).cleanup_pending,true)
assert.equal(objects.length,2)
fail=false
assert.equal(await flushFileCleanup(client),true)
assert.equal(objects.length,0)
console.log('Store files, retry queue and annual announcement tests passed.')
