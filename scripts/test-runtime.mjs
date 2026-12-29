import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { licensedEntry, prepareRuntime } from '../supabase/functions/_shared/runtime.ts'
const source='console.log("started")'
const entry=licensedEntry(source,'sku')
assert(entry.includes(readFileSync('packages/aerifvx-license-sdk/index.js','utf8').split('export { DEFAULT_ENDPOINT')[0].replace('export async','async')))
for(const mode of ['missing','invalid','offline','valid']){
 const mock=mode==='offline'?'throw Error("offline")':`return Response.json({valid:${mode==='valid'},license:{product_id:'sku'},code:'LICENSE_VALID'})`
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
for (const ext of ['mjs','js','cjs','py']) {
 const py=ext==='py'
 const body=py?'import os\nassert ("AERIFVX_"+"LICENSE"+"_"+"KEY") not in os.environ\nprint("started")':'if(process.env["AERIFVX_"+"LICENSE"+"_"+"KEY"]) throw Error("key leaked"); console.log("started")'
 const output=licensedEntry(body,'sku',ext)
 assert.ok(output)
 assert.equal(licensedEntry(output,'sku',ext),null)
 for(const mode of ['missing','invalid','offline','wrongProduct','valid']){
  const payload=JSON.stringify({valid:mode!=='invalid',code:'LICENSE_VALID',license:{product_id:mode==='wrongProduct'?'other':'sku'}})
  const setup=py?`import http.client,json
class Fake:
    status=200
    def __init__(self,*a,**k): pass
    def request(self,method,path,data,headers):
        assert json.loads(data)['product_id']=='sku'
        ${mode==='offline'?'raise OSError()':'pass'}
    def close(self): pass
    def getresponse(self): return self
    def read(self,n): return b'${payload}'
http.client.HTTPSConnection=Fake
`:`globalThis.fetch=async()=>{${mode==='offline'?'throw Error("offline")':'return Response.json('+payload+')'}};\n`
  const run=spawnSync(py?'python3':process.execPath,py?['-']:['--input-type='+ (ext==='mjs'?'module':'commonjs')],{input:setup+output,encoding:'utf8',env:{PATH:process.env.PATH,AERIFVX_LICENSE_KEY:mode==='missing'?'':'A'.repeat(28)}})
  assert.equal(run.stdout.trim(),mode==='valid'?'started':'',ext+' '+mode+run.stderr)
  assert.equal(run.status===0,mode==='valid')
 }
}
assert.equal(licensedEntry('from __future__ import annotations','sku','py'),null)
assert.equal(licensedEntry('window.alert(1)','sku','js'),null)
console.log('Runtime SDK tests passed')
