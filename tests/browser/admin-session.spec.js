import { test, expect } from '@playwright/test'

for (const state of ['expired','forbidden','temporary']) {
 test('developer session: '+state, async ({page}) => {
  const key='aerifvx_store_session'
  const user={email:'zhengqing634@gmail.com',email_confirmed_at:'2026-01-01T00:00:00Z'}
  await page.addInitScript(({key,user})=>localStorage.setItem(key,JSON.stringify({access_token:'test-old',refresh_token:'test-refresh',user})),{key,user})
  let renewals=0
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async route=>{
    const req=route.request()
    if(req.url().includes('/auth/v1/token')){
      renewals++
      return route.fulfill({status:state==='temporary'?503:200,json:{access_token:'test-new',refresh_token:'next',user}})
    }
    if(req.url().endsWith('/store-admin')){
      const current=req.headers().authorization==='Bearer test-new'
      if(!current)return route.fulfill({status:state==='forbidden'?403:401,json:{error:'拒绝访问'}})
      return route.fulfill({json:{security:{alert_level:'normal'}}})
    }
    return route.abort()
  })
  await page.goto('/#/game-store-admin')
  await expect(page.locator('.developer-admin-workspace')).toContainText(state==='expired'?'安全等级：正常':'安全等级：读取失败',{timeout:12000})
  expect(renewals).toBe(state==='forbidden'?0:1)
  expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k))?.access_token,key)).toBe(state==='expired'?'test-new':'test-old')
 })
}
