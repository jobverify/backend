import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const CAREERS_URL = 'https://artiumacademy.com/careers'
const SOURCE = 'artiumacademy'
const COMPANY = 'Artium Academy'
const ORIGIN = new URL(CAREERS_URL).origin
const APPLICATION_EMAIL = 'careers@artiumacademy.com'
const CLIENT_CHUNK = /^\/_next\/static\/chunks\/[a-z0-9_-]+\.js$/i
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function check(condition, detail) {
  if (!condition) throw new Error('Artium Academy public careers: ' + detail)
}

function nativeCareers(document) {
  const scripts = document.nodes(node => node.tag === 'script' && node.sourceNamespace === 'html'
    && ['', 'text/javascript', 'application/javascript'].includes(node.attrs.type || ''))
  const frames = scripts.filter(node => !node.attrs.src && node.raw?.trim().startsWith('self.__next_f.push('))
  const records = readLiteralFlightRecords(frames.map(node => `<script>${node.raw}</script>`).join(''), { allowEmptyAsyncStreams: true })
  const candidates = []
  const visit = (value, parent) => {
    if (!value || typeof value !== 'object') return
    if (Array.isArray(value.jobs) && value.jobs.every(row => row && Object.hasOwn(row, 'jobDetails'))) {
      const component = Array.isArray(parent) && parent[0] === '$' && parent[3] === value
        ? /^\$L([a-f0-9]+)$/i.exec(parent[1])?.[1] : null
      candidates.push({ roster: value.jobs, component })
    }
    for (const child of Object.values(value)) visit(child, value)
  }
  for (const record of records?.values() || []) if (record.kind === 'model') visit(record.value)
  check(candidates.length === 1 && candidates[0].roster.length <= 100, 'the native careers inventory is missing or ambiguous')
  const { roster, component } = candidates[0]
  const activeAssets = new Set(scripts.map(node => node.attrs.src).filter(src => CLIENT_CHUNK.test(src || '')))
  return { roster, clientAssets: component ? componentAssets(records, component, activeAssets) : [] }
}

function componentAssets(records, component, activeAssets) {
  const definition = records.get(component)?.raw
  if (!definition?.startsWith('I[')) return []
  let exportedModule
  try { exportedModule = JSON.parse(definition.slice(1)) } catch { return [] }
  const dependencies = exportedModule?.[1]
  if (!Array.isArray(dependencies) || dependencies.length > 12 || exportedModule[2] !== 'default') return []
  const assets = dependencies.map(value => {
    const ref = typeof value === 'string' && /^\$([a-f0-9]+)$/i.exec(value)?.[1]
    return ref ? records.get(ref)?.value : value
  })
  return [...new Set(assets.filter(path => activeAssets.has(path)))].reverse()
}

function supportsRoleLinks(script) {
  // The public careers component reads jobId, selects the matching role, and
  // renders its titled email link. It starts with the first role before hydration.
  const query = /([\w$]+)=\(0,[\w$]+\.useSyncExternalStore\)\([\w$]+,\(\)=>new URLSearchParams\(window\.location\.search\)\.get\("jobId"\),\(\)=>null\)/.exec(script)
  const lookup = /\.find\(([\w$]+)=>String\(\1\.jobId\)===String\(parseInt\(([\w$]+),10\)\)\)/.exec(script)
  const email = /href:`mailto:careers@artiumacademy\.com\?subject=\$\{encodeURIComponent\(`Apply for \$\{[\w$]+\.jobTitle\}`\)\}`/
  return Boolean(query && lookup && query[1] === lookup[2] && script.includes('id:"careers-role"') && email.test(script))
}

function knownIndiaCity(location) {
  if (location === 'Mumbai') return 'Mumbai'
  if (location === 'Chennai' || location === 'Thoraipakkam, Chennai') return 'Chennai'
  return null
}

function readCareersPublication(html) {
  const document = readNativeDocument(html, { sourceRanges: true })
  const publisherTitles = activeHead(html).titles
  check(publisherTitles.length === 1 && publisherTitles[0].startsWith('Careers at Artium Academy')
    && document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical' && node.attrs.href === CAREERS_URL).length === 1
    && document.nodes(node => node.tag === 'h2' && document.text(node) === 'We are currently hiring...').length === 1,
  'the official publisher identity or hiring section changed')
  const organization = document.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .map(node => JSON.parse(node.raw)).filter(model => model['@type'] === 'Organization')
  check(organization.length === 1 && organization[0].name === COMPANY && organization[0].url === 'https://artiumacademy.com/',
    'the native publisher declaration changed')

  const { roster, clientAssets } = nativeCareers(document)
  const buttons = document.nodes(node => node.tag === 'button' && node.attrs['aria-controls'] === 'careers-role')
  check(buttons.length === roster.length, 'the rendered role controls disagree with the native roster')
  if (!roster.length) {
    check(document.nodes(node => node.tag === 'p' && document.text(node) === 'No jobs available').length === 1,
      'the active careers page lacks an explicit zero statement')
    return { rows: [], clientAssets }
  }
  const selected = buttons.map((node, index) => node.attrs['aria-pressed'] === 'true' ? index : -1).filter(index => index !== -1)
  const panels = document.nodes(node => node.attrs.id === 'careers-role')
  check(selected.length === 1 && panels.length === 1, 'the visible role panel does not identify one active selection')
  const current = roster[selected[0]], panel = panels[0]
  const titles = document.nodes(node => node.tag === 'h3', panel).map(node => document.text(node))
  const apply = document.nodes(node => node.tag === 'a' && document.text(node) === 'Apply', panel)
  check(titles.length === 1 && titles[0] === clean(current.jobTitle) && apply.length === 1, 'the visible role title or application link changed')
  const application = new URL(apply[0].attrs.href)
  check(application.protocol === 'mailto:' && application.pathname === APPLICATION_EMAIL
    && application.searchParams.get('subject') === 'Apply for ' + current.jobTitle, 'the visible role application identity changed')

  const ids = new Set()
  const rows = roster.map((row, index) => {
    const detail = row.jobDetails, title = clean(row.jobTitle), location = clean(row.location)
    check(Number.isSafeInteger(row.jobId) && row.jobId > 0 && !ids.has(row.jobId) && title && location && clean(row.experience)
      && detail?.id === row.jobId && clean(detail?.jobTitle) === title && clean(detail?.jobType)
      && document.text(buttons[index]) === `${title} Experience: ${clean(row.experience)} | Location: ${location}`,
    'a role identity, title, location or detail changed')
    ids.add(row.jobId)
    const intro = extractActiveDescription(detail.description)
    const bullets = items => Array.isArray(items) ? items.map(item => extractActiveDescription(item?.value)).filter(Boolean) : []
    const criteria = [...bullets(detail.roles_responsibilites), ...bullets(detail.must_have)]
    check(intro && criteria.length > 0, 'a published role lacks complete role criteria')
    return { id: row.jobId, title, location, city: knownIndiaCity(location), employmentType: clean(detail.jobType),
      experience: clean(row.experience), description: [intro, ...criteria].join('\n'),
      applicationSubject: 'Apply for ' + row.jobTitle, nativeApplicationURL: index === selected[0] ? application.href : null }
  })
  return { rows, clientAssets }
}

export function readArtiumCareers(html) {
  return readCareersPublication(html).rows.map(({ applicationSubject, ...row }) => row)
}

export async function runCurrentCareers({ fetchImpl = globalThis.fetch, now = () => new Date().toISOString(), signal } = {}) {
  const active = AbortSignal.any([AbortSignal.timeout(45000), signal].filter(Boolean))
  const publicGet = (url, timeout = active) => boundedDeclaredPublicGet(url, {
    fetchImpl: (requested, request) => fetchImpl(requested, { ...request, cache: 'no-store', credentials: 'omit' }),
    signal: timeout,
    overflowError: new Error('Artium Academy careers publication exceeds the public read limit'),
  })
  async function read() {
    const response = await publicGet(CAREERS_URL)
    check(response.status === 200 && response.url === CAREERS_URL && /^text\/html(?:\s*;|$)/i.test(response.headers['content-type'] || ''),
      'the official careers response is unavailable')
    return readCareersPublication(Buffer.from(response.bodyBase64, 'base64').toString('utf8'))
  }
  const opening = await read(), closing = await read()
  active.throwIfAborted()
  const signature = rows => JSON.stringify(rows.map(({ nativeApplicationURL, ...record }) => record))
  check(signature(opening.rows) === signature(closing.rows), 'the careers roster changed during collection')
  const india = closing.rows.filter(row => row.city)
  const stableAssets = JSON.stringify(opening.clientAssets) === JSON.stringify(closing.clientAssets)
  let applicationClient = null
  if (india.length && stableAssets) {
    for (const path of closing.clientAssets) {
      const url = ORIGIN + path
      try {
        const response = await publicGet(url, AbortSignal.any([active, AbortSignal.timeout(6000)]))
        if ([401, 403, 429, 451].includes(response.status)) break
        if (response.status === 200 && response.url === url
          && /^(?:text|application)\/javascript(?:\s*;|$)/i.test(response.headers['content-type'] || '')
          && supportsRoleLinks(Buffer.from(response.bodyBase64, 'base64').toString('utf8'))) {
          applicationClient = url
          break
        }
      } catch {
        signal?.throwIfAborted()
        break
      }
    }
  }
  signal?.throwIfAborted()
  const observedAt = new Date(now()).toISOString()
  const complete = india.length === closing.rows.length
  const jobs = india.map(row => {
    const url = applicationClient ? CAREERS_URL + '?jobId=' + row.id : CAREERS_URL
    const nativeApplicationURL = applicationClient
      ? 'mailto:' + APPLICATION_EMAIL + '?subject=' + encodeURIComponent(row.applicationSubject)
      : row.nativeApplicationURL
    return {
      source: SOURCE, company: COMPANY, companyDomain: 'artiumacademy.com', companyCareerPage: CAREERS_URL,
      jobId: String(row.id), title: row.title, location: row.location, city: row.city, country: 'India',
      jobDescription: row.description, sourceDescription: row.description, employmentType: row.employmentType,
      sourceExperienceRequired: row.experience, sourceUrl: url, applyUrl: url, link: url,
      applicationUrlIsGeneric: !applicationClient, nativeApplicationURL,
      ...(applicationClient && { sourceApplicationIdentityUrl: CAREERS_URL }),
      postingDate: null, closingDate: null, scrapedAt: observedAt, sourceDetailComplete: true,
      sourceListingComplete: complete, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    }
  })
  attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: closing.rows.length,
    observedVacancyCount: closing.rows.length, sourceScopeComplete: false })
  return attachInventoryEvidence(jobs, { status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
    surface: CAREERS_URL, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false,
    pagesFetched: 2, reportedTotal: closing.rows.length, indiaFacetCount: complete ? jobs.length : null, verifiedAt: observedAt,
    reason: complete ? 'The published careers roster and role details matched on both reads.'
      : 'The public roster matched on both reads. Some postings lack a country-qualified worksite.' })
}
