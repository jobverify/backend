import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'

// Decode only text pushes already selected from active, literal script ASTs.
// Current Next data separates the route, rendered children, component import
// and export name into different records; push boundaries have no authority.
export function readLinkedTaniumJobs(chunks, requireFeed) {
  const html = chunks.map(chunk => '<script>self.__next_f.push('
    + JSON.stringify([1, chunk]).replace(/</g, '\\u003c') + ')</script>').join('')
  let records
  try { records = readLiteralFlightRecords(html, { allowEmptyAsyncStreams: true }) }
  catch (error) { requireFeed(false, 'Tanium current Flight framing changed: ' + error.message) }
  if (!records) return null
  // Preserve the earlier literal inline model format. A modern imported view
  // without its root cannot fall back to a global scan of job-shaped objects.
  if (!records.has('0')) {
    requireFeed(![...records.values()].some(record => record.raw.startsWith('I[')), 'Tanium current Flight root unavailable')
    return null
  }
  const model = id => {
    const record = records.get(id)
    requireFeed(record?.kind === 'model' && record.value !== undefined, 'Tanium current Flight model reference unavailable')
    return record.value
  }
  const root = model('0')
  requireFeed(Array.isArray(root?.c) && root.c.at(-1) === 'careers', 'Tanium current Flight careers route unavailable')
  let route = root?.t?.t
  const routeIds = new Set()
  while (route?.s !== '__PAGE__') {
    const reference = typeof route?.c === 'string' && route.c.match(/^\$Q([a-f\d]+)$/i)
    requireFeed(reference && !routeIds.has(reference[1]) && routeIds.size < 16, 'Tanium current Flight child route unavailable')
    routeIds.add(reference[1])
    const entries = model(reference[1])
    requireFeed(Array.isArray(entries), 'Tanium current Flight child route map changed')
    const children = entries.filter(entry => Array.isArray(entry) && entry.length === 2 && entry[0] === 'children')
    requireFeed(children.length === 1 && children[0][1] && typeof children[0][1] === 'object', 'Tanium current Flight child route is ambiguous')
    route = children[0][1]
  }
  requireFeed(route?.d?.r, 'Tanium current Flight rendered page unavailable')

  let visited = 0
  const rendered = (value, visit, references = new Set(), depth = 0) => {
    requireFeed(++visited <= 50000 && depth < 120, 'Tanium current Flight rendered traversal limit')
    if (typeof value === 'string') {
      const reference = value.match(/^\$(?:L)?([a-f\d]+)$/i)
      if (!reference) return
      const id = reference[1], record = records.get(id)
      requireFeed(record && !references.has(id), 'Tanium current Flight rendered reference unavailable or cyclic')
      if (record.kind === 'text') return
      rendered(model(id), visit, new Set([...references, id]), depth + 1)
      return
    }
    if (!Array.isArray(value)) return
    if (value[0] === '$') {
      requireFeed(value.length === 4 && value[3] && typeof value[3] === 'object' && !Array.isArray(value[3]),
        'Tanium current Flight rendered element changed')
      if (['script', 'style', 'template', 'noscript'].includes(value[1])
        || value[3].hidden === true || value[3].inert === true) return
      visit(value)
      rendered(value[3].children, visit, references, depth + 1)
    } else for (const child of value) rendered(child, visit, references, depth + 1)
  }
  const sections = []
  rendered(route.d.r, value => { if (value[1] === 'section' && value[3].id === 'jobs') sections.push(value) })
  requireFeed(sections.length === 1, 'Tanium current Flight jobs section unavailable or ambiguous')

  const exportName = (value, references = new Set()) => {
    requireFeed(typeof value === 'string', 'Tanium current Flight component export changed')
    const reference = value.match(/^\$([a-f\d]+)$/i)
    if (!reference) return value
    const id = reference[1], record = records.get(id)
    requireFeed(record && !references.has(id) && references.size < 16, 'Tanium current Flight component export unavailable or cyclic')
    if (record.kind === 'text') return record.value
    return exportName(model(id), new Set([...references, id]))
  }
  const views = []
  rendered(sections[0][3].children, value => {
    const reference = typeof value[1] === 'string' && value[1].match(/^\$L([a-f\d]+)$/i)
    if (!reference) return
    const record = records.get(reference[1])
    requireFeed(record?.raw.startsWith('I['), 'Tanium current Flight rendered component import unavailable')
    let imported
    try { imported = JSON.parse(record.raw.slice(1)) }
    catch { requireFeed(false, 'Tanium current Flight component import malformed') }
    requireFeed(Array.isArray(imported) && imported.length === 3 && Number.isSafeInteger(imported[0])
      && Array.isArray(imported[1]), 'Tanium current Flight component import changed')
    if (exportName(imported[2]) === 'CareersJobBoardView') views.push(value[3])
  })
  requireFeed(views.length === 1, 'Tanium current Flight careers view unavailable or ambiguous')
  const categories = views[0].categories
  requireFeed(Array.isArray(categories) && categories.length > 0, 'Tanium current Flight job categories unavailable')
  const rows = [], categoryIds = new Set()
  for (const category of categories) {
    requireFeed(category && typeof category.id === 'string' && category.id.trim()
      && typeof category.name === 'string' && category.name.trim() && Array.isArray(category.jobs)
      && !categoryIds.has(category.id), 'Tanium current Flight job category changed')
    categoryIds.add(category.id)
    for (const row of category.jobs) {
      requireFeed(row && Number.isSafeInteger(row.id) && row.id > 0 && typeof row.title === 'string' && row.title.trim()
        && typeof row.location === 'string' && row.location.trim(), 'Tanium current Flight native role fields changed')
      requireFeed(row.absoluteUrl === `https://job-boards.greenhouse.io/tanium/jobs/${row.id}`,
        'Tanium current Flight job account or identity changed')
      rows.push(row)
    }
  }
  return rows
}
