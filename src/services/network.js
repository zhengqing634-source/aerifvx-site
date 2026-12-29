// Bounded network requests for user-facing page loads.
// A slow or unreachable API must fail visibly instead of leaving a page spinning forever.
export async function fetchWithTimeout(input, init = {}, timeoutMs = 8000) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}
