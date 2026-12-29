import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { GojekCoverageGapError } from './nativeObservations.js'

export const LEGACY_CAREERS_URL = 'https://www.gojek.io/careers'
export const BRAND_CAREERS_URL = 'https://www.gojek.com/careers'
export const LOCALE_CAREERS_URL = 'https://www.gojek.com/en-id//careers'
export const CANONICAL_CAREERS_URL = 'https://www.gojek.com/en-id/careers'
export const PROFESSIONAL_CAREERS_URL = 'https://gojek.jobs/'

const rolePath = /^\/en-id\/careers\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/
const brandOrigin = new URL(CANONICAL_CAREERS_URL).origin
const operatorNotice = 'Gojek is a trademark of PT GoTo Gojek Tokopedia Tbk'

const requireCurrent = (condition, reason) => {
  if (!condition) throw new GojekCoverageGapError(reason)
}

const resolvesTo = (href, base, destination) => typeof href === 'string' && URL.canParse(href, base)
  && new URL(href, base).href === destination

export const isVerifiedCareersRedirect = (page, from, status, destination) => page?.status === status
  && page.url === from && resolvesTo(page.headers?.location, from, destination)

function readRoleTable(document, table) {
  const [heading, ...rows] = document.nodes(node => node.tag === 'tr', table)
  requireCurrent(heading && rows.length > 0 && rows.length <= 250, 'Current Gojek role table size changed')
  const headings = document.nodes(node => node.tag === 'th', heading).map(node => document.text(node))
  const full = headings.join('|') === 'Role|Department|Location'
  requireCurrent(full || headings.join('|') === 'Role|Location', 'Current Gojek role table headings changed')

  const roles = rows.map(row => {
    const cells = document.nodes(node => node.tag === 'td', row)
    requireCurrent(cells.length === headings.length, 'Current Gojek role row structure changed')
    const anchors = document.nodes(node => node.tag === 'a' && node.attrs.href, cells[0])
    const href = anchors[0]?.attrs.href
    requireCurrent(anchors.length === 1 && URL.canParse(href, CANONICAL_CAREERS_URL), 'Current Gojek role row declaration changed')
    const url = new URL(href, CANONICAL_CAREERS_URL)
    const nativeId = rolePath.exec(url.pathname)?.[1]
    const title = document.text(anchors[0])
    const location = document.text(cells.at(-1))
    const department = full ? document.text(cells[1]) : null
    requireCurrent(nativeId && url.origin === brandOrigin && !url.search && !url.hash && !url.username && !url.password
      && title && document.text(cells[0]) === title && location && (!full || /^Gojek\s+-\s+\S/.test(department)),
    'Current Gojek role identity or workplace declaration changed')
    return { nativeId, url: url.href, title, department, location }
  })
  requireCurrent(new Set(roles.map(role => role.nativeId)).size === roles.length, 'Current Gojek role table repeats a native ID')
  return { full, roles }
}

export function inspectCurrentGojekCareersPage(page, url) {
  requireCurrent(page.status === 200 && page.url === url && /^text\/html\b/i.test(page.headers?.['content-type'] ?? ''),
    'Current Gojek careers response changed')
  const head = activeHead(page.text)
  const doc = readNativeDocument(page.text)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const openingsHeading = doc.nodes(node => /^h[1-3]$/.test(node.tag) && doc.text(node) === 'Find Your Next Big Opportunity')
  const footer = doc.nodes(node => node.tag === 'footer' && doc.text(node).includes(operatorNotice))
  requireCurrent(head.titles.length === 1 && head.titles[0] === 'Careers | Gojek' && canonicals.length === 1
    && canonicals[0].attrs.href === CANONICAL_CAREERS_URL && openingsHeading.length === 1 && footer.length === 1
    && doc.nodes(node => node.tag === 'base').length === 0, 'Current Gojek careers identity or canonical declaration changed')

  const anchors = doc.nodes(node => node.tag === 'a' && node.attrs.href)
  const student = anchors.filter(node => doc.text(node) === 'Student'
    && resolvesTo(node.attrs.href, url, CANONICAL_CAREERS_URL))
  const professional = anchors.filter(node => doc.text(node) === 'Professional'
    && resolvesTo(node.attrs.href, url, PROFESSIONAL_CAREERS_URL))
  requireCurrent(student.length === 1 && professional.length === 1, 'Current Gojek Student or Professional declaration changed')

  const tables = doc.nodes(node => node.tag === 'table').map(table => readRoleTable(doc, table))
  const full = tables.find(table => table.full)?.roles
  const compact = tables.find(table => !table.full)?.roles
  requireCurrent(tables.length === 2 && full && compact && full.length === compact.length
    && full.every((role, index) => role.nativeId === compact[index].nativeId && role.title === compact[index].title
      && role.location === compact[index].location), 'Current Gojek role views disagree')

  const declaredRoleUrls = new Set(anchors.filter(node => URL.canParse(node.attrs.href, url))
    .map(node => new URL(node.attrs.href, url)).filter(link => link.origin === brandOrigin && rolePath.test(link.pathname)).map(link => link.href))
  requireCurrent(declaredRoleUrls.size === full.length && full.every(role => declaredRoleUrls.has(role.url)),
    'Current Gojek role links are not reconciled to their displayed rows')
  return full
}

export async function readCurrentGojekCareers(readPage) {
  const brandEntry = await readPage(BRAND_CAREERS_URL)
  requireCurrent(isVerifiedCareersRedirect(brandEntry, BRAND_CAREERS_URL, 307, LOCALE_CAREERS_URL),
    'Current Gojek locale redirect changed')

  const opening = inspectCurrentGojekCareersPage(await readPage(LOCALE_CAREERS_URL), LOCALE_CAREERS_URL)
  const roles = inspectCurrentGojekCareersPage(await readPage(CANONICAL_CAREERS_URL), CANONICAL_CAREERS_URL)
  requireCurrent(JSON.stringify(opening) === JSON.stringify(roles), 'Current Gojek locale and canonical role views disagree')

  const professional = await readPage(PROFESSIONAL_CAREERS_URL)
  requireCurrent(isVerifiedCareersRedirect(professional, PROFESSIONAL_CAREERS_URL, 301, LEGACY_CAREERS_URL),
    'Current Gojek Professional careers destination changed')

  return { source: 'gojek', sourcePublisher: 'Gojek', sourceIdentityVerified: true,
    canonicalCareerPage: CANONICAL_CAREERS_URL, professionalCareersLoop: true,
    observations: roles.map(role => ({ ...role, legalHiringEmployer: null, sourceScopeComplete: false,
      sourceListingComplete: false, lifecycleCleanupAllowed: false })),
    sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false,
    authoritativeSourceTotal: null, authoritativeIndiaFacetCount: null,
  }
}
