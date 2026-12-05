import { createHash } from 'node:crypto'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const HOME = 'https://kodnest.com/'
const CAREER = 'https://kodnest.com/career'
const MAIN = '/assets/index-D3jg0jiE.js'
const BOOTSTRAP_SHA = '9b8e62edc42c5b628b7cd37f913b335ee574dbd7ff15d4f0a0828dc3d7cdc0af'
const PROGRAMME_SHA = '701457ec642ca1083266dad075e8d75daba9033599c846544b9bfa55e8e73ba9'
const sha = value => createHash('sha256').update(value).digest('hex')
const check = (ok, message) => {
  if (!ok) throw Object.assign(Error('KodNest current employer route: ' + message), {
    code: 'KODNEST_CURRENT_EMPLOYER_CONTRACT', sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}
const parse = html => {
  check(typeof html === 'string' && Buffer.byteLength(html) <= 2000000, 'incomplete or oversized native document')
  const doc = readNativeDocument(html, { sourceRanges: true })
  return { doc, model: doc.nodes(node => node.tag === 'root')[0], head: activeHead(html) }
}
const bootstraps = page => page.doc.nodes(node => node.tag === 'script' && !node.attrs.src
  && !node.attrs.type && sha(node.raw || '') === BOOTSTRAP_SHA)
const identity = (page, expectedUrl) => {
  check(page.status === 200 && page.url === expectedUrl, 'native page status or final URL changed')
  const parsed = parse(page.html), head = parsed.head
  check(head.titles.length === 1 && head.titles[0] === 'KodNest \u2014 We Build Careers | Career Outcome Engine', 'active publisher title changed')
  for (const [attribute, key, expected] of [
    ['name', 'description', 'KodNest is a Career Outcome Engine. We Build Careers.'],
    ['name', 'author', 'KodNest'], ['name', 'twitter:site', '@KodNest'], ['property', 'og:site_name', 'KodNest'],
  ]) {
    const found = head.metas.filter(meta => meta[attribute] === key)
    check(found.length === 1 && found[0].content === expected, 'active publisher metadata changed')
  }
  const organizations = parsed.doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
  check(organizations.length === 1, 'active organization identity changed')
  let organization
  try { organization = JSON.parse(organizations[0].raw) } catch { check(false, 'active organization identity changed') }
  check(organization['@type'] === 'EducationalOrganization' && organization.name === 'KodNest'
    && organization.url === 'https://kodnest.com', 'active organization identity changed')
  check(parsed.doc.nodes(node => node.tag === 'div' && node.attrs.id === 'root').length === 1, 'native application root changed')
  check(parsed.doc.nodes(node => node.tag === 'base' || node.tag === 'meta'
    && node.attrs['http-equiv']?.toLowerCase() === 'refresh').length === 0, 'active native base or refresh changed')
  check(bootstraps(parsed).length === 1, 'expected one active reviewed bootstrap')
  const scripts = parsed.doc.nodes(node => node.tag === 'script')
  check(scripts.length === 3 && scripts.filter(node => node.attrs.src === '/__l5e/events.1851fa895e86309c.js').length === 1,
    'active publisher programme declarations changed')
  return parsed
}

// The complete reviewed programme installs the legacy route table through its
// wildcard resolver and React Navigate. These are source ranges, never evaluated.
const REVIEWED_ROUTE_RANGES = [
  ['location context', 173035, 173095], ['navigation component', 179281, 179603],
  ['path normalization', 675684, 675805], ['retired route cohort', 675811, 683322],
  ['retired detail prefixes', 683323, 683721], ['exact path map', 683722, 683759],
  ['route lookup', 683760, 683997], ['redirect resolution', 683997, 684245],
  ['wildcard resolver', 684900, 685121], ['wildcard installation', 721492, 721532],
]

export async function readCurrentEmployerRoute({ homepage, fetchPage, fetchText, now, signal, metadataFreeControl }) {
  const possible = parse(homepage.html)
  if (!bootstraps(possible).length) return null
  const home = identity(homepage, HOME)
  signal.throwIfAborted()
  const programmeUrl = new URL(MAIN, homepage.url).href
  const read = await fetchText(programmeUrl, { withMetadata: true })
  signal.throwIfAborted()
  const originalSource = typeof read === 'string' ? read : read?.text
  const status = typeof read === 'string' ? null : read?.status ?? null
  const finalUrl = typeof read === 'string' ? null : read?.url ?? null
  const contentType = typeof read === 'string' ? null : read?.contentType ?? null
  check(status === null || status === 200, 'native programme HTTP status changed')
  check(finalUrl === null || finalUrl === programmeUrl, 'native programme final URL changed')
  check(contentType === null || /^(?:application|text)\/(?:javascript|ecmascript)(?:\s*;|$)/i.test(contentType), 'native programme MIME changed')
  check(typeof originalSource === 'string' && sha(originalSource) === PROGRAMME_SHA, 'reviewed whole programme changed')
  const careers = await fetchPage(CAREER)
  signal.throwIfAborted()
  const career = identity(careers, CAREER)
  const verifiedAt = now()
  signal.throwIfAborted()
  check(typeof verifiedAt === 'string' && Number.isFinite(Date.parse(verifiedAt)), 'invalid observation clock')
  return {
    source: 'kodnest', employerCareersRoute: CAREER, employerCareersRouteRetired: true,
    sourceScopeComplete: false, companyScopeComplete: false, lifecycleCleanupAllowed: false,
    companyGlobalTotal: null, companyIndiaTotal: null, observedVacancyCount: null,
    listingComplete: false, countryScopeComplete: false, criteriaComplete: false,
    availabilityComplete: false, applicationContextComplete: false, verifiedEmpty: false,
    studentJobBoardSubstituted: false, publisherJavaScriptExecuted: false, applicationActions: 0,
    metadataFreeControl, verifiedAt,
    nativeEntryModels: {
      homepage: { url: homepage.url, originalHTML: homepage.html, model: home.model },
      careers: { url: careers.url, originalHTML: careers.html, model: career.model },
    },
    nativeProgramme: { url: programmeUrl, originalSource, bodySHA256: PROGRAMME_SHA, bootstrapSHA256: BOOTSTRAP_SHA },
    reviewedRouteModel: {
      root: '/career', detailPrefix: '/career/', destination: '/', action: '301', note: 'Legacy page archived',
      studentJobsRoute: '/jobs', studentJobsSubstitutionAllowed: false,
      completeSourceOwners: REVIEWED_ROUTE_RANGES.map(([owner, start, end]) => ({ owner, start, end, source: originalSource.slice(start, end) })),
    },
    retainedResponses: [
      { url: 'https://www.kodnest.com/', status: homepage.status, finalUrl: homepage.url, bodyBytes: Buffer.byteLength(homepage.html), bodySHA256: sha(homepage.html) },
      { url: programmeUrl, status, finalUrl, contentType, bodyBytes: Buffer.byteLength(originalSource), bodySHA256: PROGRAMME_SHA },
      { url: CAREER, status: careers.status, finalUrl: careers.url, bodyBytes: Buffer.byteLength(careers.html), bodySHA256: sha(careers.html) },
    ],
    reasons: ['current-public-employer-careers-route-retired-to-homepage', 'student-placement-inventory-does-not-establish-company-openings',
      'company-country-criteria-availability-application-and-lifecycle-scopes-unqualified'],
  }
}
