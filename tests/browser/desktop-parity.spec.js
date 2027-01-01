import {test, expect} from '@playwright/test'

test('both shops retain desktop geometry and full controls on phones', async ({page,isMobile}) => {
  await page.addInitScript(() => sessionStorage.setItem('aerifvx_store_consent_guest_v1','accepted'))
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
    if (route.request().url().endsWith('/merchant-portal')) return route.fulfill({json:{
      merchant:{store_name:'测试店铺',id:'m1',status:'approved',server_enabled:true},products:['day','week','month'].map(product_id=>({
        product_id,game:'测试',product_name:product_id,active:true,merchant_price_cents:1000,developer_price_cents:1000,duration:'1 天'
      }))
    }})
    return route.abort()
  })
  for (const path of ['game-store','merchant/example']) {
    await page.setViewportSize({width:980,height:1750})
    await page.goto('/#/'+path)
    const gridSelector = (path === 'game-store' ? '#store-v2-catalog' : '#merchant-products') + ' .store-v2-grid'
    await page.locator(gridSelector).first().waitFor()
    const layout = () => page.evaluate(() => {
      const row = document.querySelector('.store-v2-grid')
      const tools = document.querySelector('.store-v2-tools')
      const art = document.querySelector('.store-v2-hero-art')
      return {
        vw:document.documentElement.clientWidth, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
        columns:getComputedStyle(row).gridTemplateColumns.split(' ').length, row:row.clientWidth,
        controls:tools.scrollWidth-tools.clientWidth, art:art.clientWidth, position:getComputedStyle(art).position
      }
    })
    const ref=await layout()
    expect(ref.vw).toBe(980)
    expect(ref.columns).toBe(3)
    expect(ref.controls).toBeLessThanOrEqual(1)
    if (isMobile) for (const width of [320,390,412,690,844]) {
      await page.setViewportSize({width,height:800})
      const current=await layout()
      expect(current.overflow).toBeLessThanOrEqual(1)
      expect({...current,overflow:0}).toEqual({...ref,overflow:0})
    }
  }
})
