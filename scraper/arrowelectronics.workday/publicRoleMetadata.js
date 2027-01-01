import { extractActiveDescription, activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { jobDescriptionBody } from './parser.js'

const employer = 'Arrow Electronics'
const normalize = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const indiaLocation = value => /,\s*India$/i.test(normalize(value))

function assertMetadata(condition, detail) {
  if (!condition) throw Object.assign(new Error('Arrow public role metadata: ' + detail), {
    softFailure: true, abortRetries: true, failureKind: 'surface_drift_or_fail_closed', lifecycleCleanupAllowed: false,
  })
}

function * publishedModels(value) {
  if (Array.isArray(value)) {
    for (const entry of value) yield * publishedModels(entry)
  } else if (value && typeof value === 'object') {
    yield value
    if (Array.isArray(value['@graph'])) yield * publishedModels(value['@graph'])
  }
}

const hasType = (model, name) => [model['@type']].flat().includes(name)
export const isExternalRole = record => record.siteType === 'external' && Array.isArray(record.jobVisibility)
  && record.jobVisibility.length === 1 && record.jobVisibility[0] === 'external'

// Some live role pages omit JobPosting while still publishing a role-specific
// title, worksite, canonical and breadcrumb alongside their native full details.
export function verifyPublicRoleMetadata(html, { structuredData, canonical }, row, job) {
  const detail = job.nativeDetail
  const location = normalize(detail.location)
  assertMetadata(isExternalRole(row) && isExternalRole(detail) && normalize(row.location) === location && indiaLocation(location)
    && job.nativeCountryEvidence.secondaryPlacements.every(place => place.code === 'IN'),
  'the visible and native India worksite declarations are incomplete or contradictory')
  const criteria = extractActiveDescription(jobDescriptionBody(detail.description))
  assertMetadata(criteria?.length >= 200, 'the native Job Description section lacks authored criteria')

  const pageModels = [...publishedModels(structuredData)]
  assertMetadata(!pageModels.some(model => hasType(model, 'JobPosting')),
    'the page has an unqualified JobPosting declaration')
  const pages = pageModels.filter(model => hasType(model, 'WebPage'))
  const trails = pageModels.filter(model => hasType(model, 'BreadcrumbList'))
  const trail = trails[0]?.itemListElement
  const role = Array.isArray(trail) ? trail.at(-1) : null
  assertMetadata(pages.length === 1 && pages[0].name === 'Job' && pages[0].url === canonical
    && trails.length === 1 && role?.['@type'] === 'ListItem'
    && role.name === row.title && role.item === canonical, 'the public page or role breadcrumb does not match this posting')

  const { titles, metas } = activeHead(html)
  const values = property => metas.filter(meta => meta.property === property).map(meta => normalize(meta.content))
  const matches = (property, expected) => {
    const found = values(property)
    return found.length === 1 && found[0] === expected
  }
  const category = normalize(detail.category)
  const publicTitle = normalize(row.title) + ' job in ' + location + ' | ' + category + ' jobs at ' + employer
  assertMetadata(category && titles.length === 1 && normalize(titles[0]) === publicTitle
    && matches('og:title', publicTitle) && matches('og:url', canonical) && matches('og:site_name', employer),
  'the public title, employer or worksite does not match the native posting')
  return { canonical, title: publicTitle, employer, worksite: location }
}
