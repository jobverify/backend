import {flightField, INDEX} from './currentProtocol20261120.js'
import {all, authoredLines, cls, disabled, need, norm, one, page} from './currentFacts20261120.js'

const summaryFields = new Set(['id', 'title', 'slug', 'formatted_experience_range', 'is_active'])
const categoryFields = new Set(['id', 'category_name', 'sequence', 'total_openings', 'is_active', 'total_applicants', 'job_post'])
const ownerFields = new Set(['jobOpenings', 'limit', 'error', 'isLoading'])
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = node => authoredLines(node).join(' ')
const live = node => !node.inert && !node.inactive
const namedClass = (node, name) => (node.attrs.class ?? '').split(/\s+/).some(value => /^jobItem-module[^\s]*__/.test(value) && value.endsWith('__' + name))
const unknown = (value, fields, label) => object(value)
  ? Object.keys(value).filter(key => !fields.has(key)).map(key => `unreviewed ${label} field ${key}`)
  : [`malformed ${label} object`]
const positiveId = value => Number.isSafeInteger(value) && value > 0

// The current page renders job_post directly. Its category display totals are
// not a pagination contract: the saved native page has 35 summaries and 49
// advertised openings. Bind every retained row to its own server-rendered card;
// an ambiguous row cannot suppress otherwise qualified siblings.
export function embeddedListing(html) {
  const p = page(html, INDEX)
  need(norm(text(one(p.d.nodes(node => node.tag === 'h1'), 'native openings heading'))) === 'Job Openings', 'native openings heading differs')
  const f = flightField(html, 'jobOpenings')
  const declaration = f.imports.get(f.owner.reference)
  need(Array.isArray(declaration) && Number.isSafeInteger(declaration[0]) && Array.isArray(declaration[1]) && declaration[2] === 'default', 'native openings owner declaration missing')
  const declaredScripts = new Set(p.d.nodes(node => node.tag === 'script' && node.attrs.src).map(node => node.attrs.src))
  need(declaration[1].some(path => typeof path === 'string' && /^\/_next\/static\/chunks\/[a-zA-Z0-9_.-]+\.js$/.test(path) && declaredScripts.has(path)), 'native openings owner has no literal page script')
  need(Array.isArray(f.value) && f.value.length > 0 && f.value.length <= 100, 'nonempty native category array unavailable')
  const ownerHolds = unknown(f.owner.props, ownerFields, 'listing owner')
  if (f.owner.props.error || f.owner.props.isLoading) ownerHolds.push('native listing owner is loading or reports an error')
  if (f.owner.props.limit != null && f.owner.props.limit !== false) ownerHolds.push('native listing owner is limited or has an unreviewed limit')
  const blocks = p.d.nodes(node => cls(node, 'accordion-item'))
  const allCards = p.d.nodes(node => namedClass(node, 'item'))
  const usedCards = new Set(), rows = [], categories = [], scopeHolds = []
  let advertisedOpenings = 0
  for (const category of f.value) {
    const holds = [...ownerHolds, ...unknown(category, categoryFields, 'category')]
    const originalCategory = structuredClone(category)
    if (!object(category)) { categories.push({originalCategory, holds}); scopeHolds.push('native category object malformed'); continue }
    if (!positiveId(category.id)) holds.push('native category identifier malformed')
    if (typeof category.category_name !== 'string' || !norm(category.category_name)) holds.push('native category name malformed')
    if (category.is_active !== true) holds.push('native category is not explicitly active')
    if (!Number.isSafeInteger(category.sequence) || category.sequence < 0) holds.push('native category sequence malformed')
    if (!Number.isSafeInteger(category.total_openings) || category.total_openings < 0) holds.push('native category display count malformed')
    else advertisedOpenings += category.total_openings
    if (!Number.isSafeInteger(category.total_applicants) || category.total_applicants < 0) holds.push('native category applicant count malformed')
    if (!Array.isArray(category.job_post) || category.job_post.length > 1000) {
      holds.push('native category summary array malformed')
      categories.push({originalCategory, holds}); scopeHolds.push(...holds); continue
    }
    const candidates = blocks.filter(block => {
      const headings = all(block, node => live(node) && node.tag === 'h2')
      if (headings.length !== 1) return false
      const match = /^(.*?)\s*\(\s*(\d+)\s*\)$/.exec(text(headings[0]))
      return match && norm(match[1]) === norm(category.category_name) && Number(match[2]) === category.total_openings
    })
    const block = candidates.length === 1 ? candidates[0] : null
    if (category.job_post.length && !block) holds.push('native category heading/count is missing or ambiguous')
    const cards = block ? all(block, node => live(node) && namedClass(node, 'item')) : []
    categories.push({id: category.id, name: category.category_name, advertisedOpenings: category.total_openings, observedSummaries: category.job_post.length, originalCategory, holds})
    for (const record of category.job_post) {
      const rowHolds = [...holds, ...unknown(record, summaryFields, 'summary')]
      const row = {id: object(record) && ['number', 'string'].includes(typeof record.id) ? String(record.id) : null, title: object(record) && typeof record.title === 'string' ? record.title : null, slug: object(record) && typeof record.slug === 'string' ? record.slug : null, departmentId: category.id, department: category.category_name, url: null, holds: rowHolds, originalRecord: structuredClone(record), originalCategory: structuredClone(category), nativeLinks: []}
      rows.push(row)
      if (!object(record)) continue
      if (!positiveId(record.id)) rowHolds.push('native summary identifier malformed')
      if (typeof record.title !== 'string' || !norm(record.title)) rowHolds.push('native summary title malformed')
      if (typeof record.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.slug)) rowHolds.push('native summary slug malformed')
      if (typeof record.formatted_experience_range !== 'string' || !norm(record.formatted_experience_range)) rowHolds.push('native experience label malformed')
      if (record.is_active !== true) rowHolds.push('native summary is not explicitly active')
      const matches = cards.filter(card => {
        const titles = all(card, node => live(node) && namedClass(node, 'item_title'))
        return titles.length === 1 && norm(text(titles[0])) === norm(record.title)
      })
      const card = matches.length === 1 ? matches[0] : null
      if (!card) { rowHolds.push('native summary title card is missing or ambiguous'); continue }
      usedCards.add(card)
      const labels = all(card, node => live(node) && namedClass(node, 'item_year'))
      if (labels.length !== 1 || norm(text(labels[0])) !== norm(record.formatted_experience_range)) rowHolds.push('native summary experience label differs')
      const links = all(card, node => live(node) && node.tag === 'a')
      row.nativeLinks = links.map(link => ({href: link.attrs.href ?? null, label: text(link), disabled: disabled(link)}))
      const expectedPath = typeof record.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.slug) ? '/careers/job-openings/' + record.slug : null
      const targets = links.map(link => {
        try {
          const target = new URL(link.attrs.href, INDEX)
          return !disabled(link) && target.origin === new URL(INDEX).origin && target.pathname === expectedPath && !target.search && !target.hash && !target.username && !target.password ? target.href : null
        } catch { return null }
      })
      if (links.length !== 2 || targets.some(target => !target) || new Set(targets).size !== 1 || links.filter(link => norm(text(link)) === 'Apply now').length !== 1) rowHolds.push('native title/application href is missing, changed or ambiguous')
      else row.url = targets[0]
    }
  }
  const seenIds = new Map(), seenSlugs = new Map(), seenCategories = new Map()
  for (const category of categories) {
    const matches = seenCategories.get(category.id) ?? []
    matches.push(category); seenCategories.set(category.id, matches)
  }
  for (const row of rows) for (const [map, value] of [[seenIds, row.id], [seenSlugs, row.slug]]) {
    if (value == null) continue
    const matches = map.get(value) ?? []; matches.push(row); map.set(value, matches)
  }
  for (const map of [seenIds, seenSlugs]) for (const matches of map.values()) if (matches.length > 1) for (const row of matches) row.holds.push('duplicate native summary identifier or slug')
  for (const [id, matches] of seenCategories) if (matches.length > 1) for (const row of rows.filter(row => row.departmentId === id)) row.holds.push('duplicate native category identifier')
  if (allCards.length !== usedCards.size) scopeHolds.push('rendered native cards are not all uniquely bound to embedded summaries')
  if (!rows.length) scopeHolds.push('no verified nonempty embedded role inventory')
  return {rows, categories, advertisedOpenings, observedSummaries: rows.length, scopeHolds, originalOwner: structuredClone(f.owner.originalTuple), ownerDeclaration: structuredClone(declaration), companyIndiaTotal: null, companyGlobalTotal: null, sourceListingComplete: false, lifecycleCleanupAllowed: false}
}
