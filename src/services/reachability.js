// Browser network flags are hints. Only the monitor publishes confirmed outages.
export const connectivity = new EventTarget()
let state = 'ok'
export const isDisconnected = () => state === 'lost'

export function publishStatus(next) {
  if (state === next) return
  state = next
  if (next === 'lost') connectivity.dispatchEvent(new Event('lost'))
  if (next === 'ok') connectivity.dispatchEvent(new Event('restored'))
}

// The worker never caches either probe. Check the body to reject a captive portal,
// Pages' SPA fallback or a challenge returned with a 200 status.
export async function probeSite(secondary, controller) {
  const timeout = setTimeout(() => controller.abort(), 7500)
  const resource = secondary ? './manifest.webmanifest' : './connection.txt'
  try {
    const response = await fetch(new URL(resource, document.baseURI), {
      cache: 'no-store', credentials: 'omit', redirect: 'manual',
      referrerPolicy: 'no-referrer', signal: controller.signal
    })
    if (!response.ok || response.headers.has('cf-mitigated')) return 'response'
    const body = await response.text()
    if (!secondary) return body.trim() === 'aerifvx-ready' ? 'ok' : 'response'
    try { return JSON.parse(body).short_name === 'AeRifvX' ? 'ok' : 'response' }
    catch { return 'response' }
  } catch { return controller.signal.aborted ? 'timeout' : 'unreachable' }
  finally { clearTimeout(timeout) }
}
