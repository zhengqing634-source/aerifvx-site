// Keep shared links on the storefront that the visitor can already reach.
const origins = ['https://ax.xavio.icu','https://aerifvx-site.pages.dev']
export const storeOrigin = origins.includes(window.location.origin) ? window.location.origin :
  window.location.origin==='https://zhengqing634-source.github.io' ? window.location.origin+'/aerifvx-site' : origins[0]
