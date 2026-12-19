// A myworkdaysite host serves several tenants. Its public recruiting prefix
// must agree with the CXS tenant and board before a listing row can be hydrated.
const safeSegments = pathname => pathname.split('/').every(segment => {
  const decoded = decodeURIComponent(segment)
  return decoded && decoded !== '.' && decoded !== '..'
    && !/[\u0000-\u0020\u007f/\\?#]/u.test(decoded) && !/%[a-f\d]{2}/i.test(decoded)
})

// Read original absolute URL path bytes before WHATWG URL normalization can
// erase dot segments or reinterpret backslashes. Context and native row paths
// must use the same unambiguous segment spelling, including tenant and board.
const safeRawContextPath = value => {
  if (typeof value !== 'string' || /[\u0000-\u0020\u007f\\]/u.test(value)) return false
  const absolute = value.match(/^https:\/\/[^/?#]+(\/[^?#]*)?(?:\?[^#]*)?(?:#.*)?$/i)
  if (!absolute) return false
  const pathname = (absolute[1] || '').replace(/^\//, '').replace(/\/$/, '')
  return !pathname || safeSegments(pathname)
}

export const matchesWorkdayListingRoleUrl = ({externalPath, canonicalLink, baseUrl, jobsApiUrl}) => {
  if (typeof externalPath !== 'string' || !externalPath.startsWith('/job/')
    || /[\u0000-\u0020\u007f\\?#]/u.test(externalPath)) return false
  try {
    if (!safeSegments(externalPath.slice(1))
      || ![baseUrl, jobsApiUrl, canonicalLink].every(safeRawContextPath)) return false
    const base = new URL(baseUrl), api = new URL(jobsApiUrl), role = new URL(canonicalLink)
    if ([base, api, role].some(url => url.protocol !== 'https:' || url.username || url.password)
      || base.origin !== api.origin || role.origin !== api.origin
      || api.search || api.hash || role.search || role.hash) return false
    const binding = api.pathname.match(/^\/wday\/cxs\/([^/]+)\/([^/]+)\/jobs$/)
    if (!binding) return false
    const [, tenant, board] = binding
    const withoutLocale = pathname => pathname.replace(/^\/[a-z]{2}-[a-z]{2}(?=\/)/i, '')
    let prefix
    if (/\.myworkdaysite\.com$/i.test(base.hostname)) {
      prefix = `/recruiting/${tenant}/${board}`
      if (withoutLocale(base.pathname).replace(/\/$/, '') !== prefix) return false
    } else if (/\.myworkdayjobs\.com$/i.test(base.hostname)) {
      prefix = '/' + board
      if (base.hostname.split('.')[0] !== tenant
        || ![prefix, api.pathname].includes(withoutLocale(base.pathname).replace(/\/$/, ''))) return false
    } else return false
    return withoutLocale(role.pathname) === prefix + externalPath
  } catch { return false }
}
