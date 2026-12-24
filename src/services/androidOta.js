import { Capacitor } from '@capacitor/core'
import { CapacitorUpdater } from '@capgo/capacitor-updater'

const MANIFEST_URL = 'https://zhengqing634-source.github.io/aerifvx-site/updates/android/stable.json'
const RELEASE_PREFIX = 'https://github.com/zhengqing634-source/aerifvx-site/releases/download/ota-v'
const CHECK_INTERVAL_GUARD = 'aerifvx_ota_check_started'

function parseVersion(value) {
  if (typeof value !== 'string') return null
  const match = value.trim().match(/^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/)
  return match ? match.slice(1).map(Number) : null
}

function isNewerVersion(candidate, current) {
  const next = parseVersion(candidate)
  const active = parseVersion(current)
  if (!next) return false
  if (!active) return candidate !== current
  for (let index = 0; index < 3; index += 1) {
    if (next[index] > active[index]) return true
    if (next[index] < active[index]) return false
  }
  return false
}

function isTrustedBundleUrl(url, version) {
  if (typeof url !== 'string' || !parseVersion(version)) return false
  return url === `${RELEASE_PREFIX}${version}/aerifvx-web-bundle.zip`
}

async function checkAndQueueUpdate() {
  const response = await fetch(`${MANIFEST_URL}?t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000)
  })
  if (!response.ok) throw new Error(`OTA manifest request failed: ${response.status}`)

  const manifest = await response.json()
  if (
    manifest?.schemaVersion !== 1 ||
    manifest?.platform !== 'android' ||
    manifest?.enabled !== true ||
    !parseVersion(manifest?.version) ||
    !/^[a-f0-9]{64}$/i.test(manifest?.checksum || '') ||
    !isTrustedBundleUrl(manifest?.url, manifest?.version)
  ) return

  const active = await CapacitorUpdater.current()
  const activeVersion = active?.bundle?.version || active?.native || '0.0.0'
  if (!isNewerVersion(manifest.version, activeVersion)) return

  const queued = await CapacitorUpdater.getNextBundle()
  if (queued?.version === manifest.version) return

  const bundle = await CapacitorUpdater.download({
    url: manifest.url,
    version: manifest.version,
    checksum: manifest.checksum.toLowerCase()
  })

  if (!bundle?.id) throw new Error('OTA bundle download did not return a bundle ID')
  await CapacitorUpdater.next({ id: bundle.id })
}

export async function initializeAndroidOta() {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return
  if (globalThis[CHECK_INTERVAL_GUARD]) return
  globalThis[CHECK_INTERVAL_GUARD] = true

  try {
    // Must happen on every launch and before update/network initialization.
    await CapacitorUpdater.notifyAppReady()
  } catch (error) {
    console.warn('[AeRifvX OTA] App-ready acknowledgement failed', error)
    return
  }

  // Let the first screen settle; updates are staged for the next background
  // or relaunch so checkout, authentication, and admin work are not interrupted.
  window.setTimeout(() => {
    checkAndQueueUpdate().catch((error) => {
      console.warn('[AeRifvX OTA] Update check skipped safely', error)
    })
  }, 5000)
}
