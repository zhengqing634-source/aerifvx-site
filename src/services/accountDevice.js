const DEVICE_KEY = 'aerifvx_account_device_v1'

export function getAccountDeviceInfo() {
  let deviceId = ''
  try { deviceId = localStorage.getItem(DEVICE_KEY) || '' } catch {}
  if (!deviceId) {
    try { deviceId = sessionStorage.getItem(DEVICE_KEY) || '' } catch {}
  }

  if (!/^[a-f0-9-]{32,64}$/i.test(deviceId)) {
    deviceId = globalThis.crypto?.randomUUID?.() ||
      [1, 2, 3, 4].map(() => Math.random().toString(16).slice(2)).join('-')
    try {
      localStorage.setItem(DEVICE_KEY, deviceId)
    } catch {
      try { sessionStorage.setItem(DEVICE_KEY, deviceId) } catch {}
    }
  }

  const nav = globalThis.navigator
  const model = String(nav?.userAgentData?.platform || nav?.platform || 'Browser device').slice(0, 120)
  return { device_id: deviceId, device_model: model }
}
