export function eightfoldIndiaSearchURL(origin, domain, start) {
  return `${origin}/api/pcsx/search?domain=${encodeURIComponent(domain)}&query=&location=India&start=${start}&sort_by=distance&`
}

export function declaredEightfoldSearchClient(doc, board) {
  const origin = new URL(board).origin
  const clients = doc.nodes(node => node.tag === 'script' && node.attrs.src && URL.canParse(node.attrs.src, board))
    .map(node => new URL(node.attrs.src, board))
    .filter(url => url.origin === origin && !url.username && !url.password && !url.hash && !url.search
      && /^\/gen\/js\/pcsxPwa\.[a-f0-9]{16}\.js$/.test(url.pathname))
  return clients.length === 1 ? clients[0].href : null
}

export function confirmsEightfoldLocationSearch(script) {
  return /\/api\/pcsx\/search\?domain=[\s\S]{0,300}&query=[\s\S]{0,140}&location=[\s\S]{0,140}&start=[\s\S]{0,140}&sort_by=/.test(script)
}

export function hasEightfoldDistanceSearchFilters(data) {
  const filters = data.appliedFilters
  return data.sortBy === 'distance' && filters && typeof filters === 'object' && !Array.isArray(filters)
    && Object.keys(filters).length === 2
    && Array.isArray(filters.includeRemote) && filters.includeRemote.length === 1 && filters.includeRemote[0] === '1'
    && Array.isArray(filters.includeRelocation) && filters.includeRelocation.length === 1 && filters.includeRelocation[0] === '0'
}
