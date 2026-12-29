const ORIGIN = 'https://phg.tbe.taleo.net'
const COOKIE_PATH = '/phg02/ats'
const publicPaths = new Set(['jobSearch', 'searchResults', 'viewRequisition'].map(name => COOKIE_PATH + '/careers/v2/' + name))
const need = (condition, message) => { if (!condition) throw new Error('Excelacom native: ' + message) }

// One run's ordinary public board session only. No browser/user cookie store,
// persistence, application requests or cross-origin cookie forwarding.
export const createNativeSessionReader = () => {
  let session = null
  return async (url, options = {}) => {
    options.signal?.throwIfAborted()
    const target = new URL(url), native = target.origin === ORIGIN && publicPaths.has(target.pathname)
    if (native) need(!target.username && !target.password && !target.hash, 'anonymous session request scope changed')
    if (native && target.pathname.endsWith('/searchResults') && target.searchParams.has('next')) {
      need(session, 'anonymous native session unavailable for declared continuation')
    }
    const headers = { Accept: 'text/html,application/xhtml+xml' }
    if (native && session) headers.Cookie = 'JSESSIONID=' + session
    const response = await fetch(url, { method: 'GET', redirect: 'manual', credentials: 'omit', headers,
      signal: options.signal || AbortSignal.timeout(45000) })
    // Preserve the existing text-reader behavior. The caller still validates
    // status, response identity, body size and explicit access gates.
    const body = await response.text()
    options.signal?.throwIfAborted()
    if (native && response.status === 200 && response.url === url && !response.redirected) {
      const issued = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie()
        : [response.headers.get('set-cookie')].filter(Boolean)
      const relevant = issued.filter(value => /^JSESSIONID=/i.test(value.trim()))
      need(relevant.length <= 1, 'anonymous session cookie is ambiguous')
      if (relevant.length) {
        const parts = relevant[0].split(';').map(value => value.trim())
        const value = /^JSESSIONID=([A-Za-z0-9._-]{1,1024})$/.exec(parts.shift())?.[1]
        const attributes = new Map()
        for (const part of parts) {
          const equal = part.indexOf('='), name = (equal < 0 ? part : part.slice(0, equal)).toLowerCase()
          need(!attributes.has(name), 'anonymous session cookie scope is ambiguous')
          attributes.set(name, equal < 0 ? null : part.slice(equal + 1))
        }
        need(value && attributes.size === 3 && attributes.get('path') === COOKIE_PATH
          && attributes.has('secure') && attributes.get('secure') === null
          && attributes.has('httponly') && attributes.get('httponly') === null,
        'anonymous session cookie scope changed')
        need(session === null || session === value, 'anonymous session changed during native traversal')
        session = value
      }
    }
    return { status: response.status, url: response.url, body }
  }
}
