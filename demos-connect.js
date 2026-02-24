/**
 * Demos Wallet Connect — minimal helper
 *
 * Usage:
 *   const { address, provider } = await connectDemos()
 *   const ids = await getDemosIdentities(provider)
 */

/**
 * Discover and connect to the Demos Wallet extension.
 * Retries discovery up to `maxRetries` times.
 * @param {{ maxRetries?: number, retryDelay?: number }} options
 * @returns {Promise<{ provider: object, address: string }>}
 */
export async function connectDemos({ maxRetries = 5, retryDelay = 600 } = {}) {
  if (typeof window === 'undefined') throw new Error('Browser environment required')

  const provider = await discoverProvider(maxRetries, retryDelay)
  if (!provider) throw new Error('Demos Wallet extension not found')

  // Check if already connected
  const accounts = await provider.accounts().catch(() => ({ success: false }))
  if (accounts.success && accounts.data) {
    const address = typeof accounts.data === 'string' ? accounts.data : accounts.data.address
    return { provider, address }
  }

  // Request connection
  const res = await provider.request({ method: 'connect' })
  if (!res.success) throw new Error(res.error?.message || 'Connection denied')

  const address = typeof res.data === 'string' ? res.data : res.data?.address
  if (!address) throw new Error('No address returned')

  return { provider, address }
}

/**
 * Fetch all linked identities (wallets + web2 accounts).
 * @param {object} provider — Demos provider from connectDemos()
 * @returns {Promise<{ wallets: object[], web2: object }>}
 */
export async function getDemosIdentities(provider) {
  if (!provider) throw new Error('Provider required')

  const [xmRes, web2Res] = await Promise.all([
    provider.request({ method: 'getXmIdentities' }).catch(() => ({ success: false })),
    provider.request({ method: 'getWeb2Identities' }).catch(() => ({ success: false }))
  ])

  const fullMap = xmRes.success ? (xmRes.data?.response || xmRes.data || {}) : {}
  const xmWallets = fullMap.xm ? Object.values(fullMap.xm) : []
  const web2 = fullMap.web2 || {}

  if (web2Res.success && Object.keys(web2).length === 0) {
    Object.assign(web2, web2Res.data?.response || web2Res.data || {})
  }

  return { wallets: xmWallets, web2 }
}

/**
 * Sign a message with the Demos wallet.
 * @param {object} provider
 * @param {string} message
 * @returns {Promise<string>} signature
 */
export async function signMessage(provider, message) {
  const res = await provider.request({ method: 'sign', params: [message] })
  if (!res.success) throw new Error(res.error?.message || 'Sign rejected')
  return typeof res.data === 'string' ? res.data : res.data?.signature
}

// --- Internal ---

function discoverProvider(maxRetries, retryDelay) {
  return new Promise((resolve) => {
    let found = false
    let attempts = 0

    const onAnnounce = (evt) => {
      if (found) return
      const p = evt?.detail?.provider
      if (!p) return
      found = true
      window.removeEventListener('demosAnnounceProvider', onAnnounce)
      resolve(p)
    }

    window.addEventListener('demosAnnounceProvider', onAnnounce)

    const tryDiscover = () => {
      if (found) return

      // Check global fallbacks
      const g = window.demos?.provider || window.demosProvider || window.demos
      if (g && typeof g.request === 'function') {
        found = true
        window.removeEventListener('demosAnnounceProvider', onAnnounce)
        resolve(g)
        return
      }

      window.dispatchEvent(new Event('demosRequestProvider'))
      attempts++

      if (attempts < maxRetries) {
        setTimeout(tryDiscover, retryDelay)
      } else {
        setTimeout(() => { if (!found) resolve(null) }, retryDelay)
      }
    }

    tryDiscover()
  })
}
