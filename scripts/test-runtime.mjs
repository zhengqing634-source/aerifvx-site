import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { licensedEntry, prepareRuntime } from '../supabase/functions/_shared/runtime.ts'
const source='console.log("started")'
const entry=licensedEntry(source,'sku')
assert(entry.includes(readFileSync('packages/aerifvx-license-sdk/index.js','utf8').split('export { DEFAULT_ENDPOINT')[0].replace('export async','async')))
for(const mode of ['missing','invalid','offline','valid']){
 const mock=mode==='offline'?'throw Error("offline")':`return Response.json({valid:${mode==='valid'},code:'LICENSE_VALID'})`
 const run=spawnSync(process.execPath,['--input-type=module'],{input:`globalThis.fetch=async (url,opts)=>{if(JSON.parse(opts.body).product_id!=='sku')throw Error("wrong sku");${mock}};\n`+entry,env:{AERIFVX_LICENSE_KEY:mode==='missing'?'':'A'.repeat(28)},encoding:'utf8'})
 assert.equal(run.stdout.trim(),mode==='valid'?'started':'')
 assert.equal(run.status===0,mode==='valid')
}
const db={storage:{from:()=>({download:async()=>({data:new Blob([source])}),upload:async(path,data)=>{assert.equal(new TextDecoder().decode(data),entry);return {}}})}}
for(const [name,text,status] of [['x.apk',source,'pending_sdk'],['x.mjs','mismatch','pending_sdk'],['x.mjs',source,'active']]){
 const r=await prepareRuntime(db,'sku','file',name,source.length,[{name,text}])
 assert.equal(r.status,status)
 if(status==='active')assert.match(r.storage_path,/^licensed-runtime\//)
}
assert.equal(licensedEntry('import "foo"','sku'),null)
console.log('Runtime SDK tests passed')
