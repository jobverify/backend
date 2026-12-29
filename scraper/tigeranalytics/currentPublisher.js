import { setTimeout as delay } from 'node:timers/promises'
import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { CANONICAL_CITIES } from '../../scraper-support/utils/cities.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const CAREER_PAGE_URL = 'https://www.tigeranalytics.com/about-us/current-openings/'
export const INDIA_LISTING_URL = 'https://www.tigeranalytics.com/wp-admin/admin-ajax.php'
export const PORTAL_ENTRY = 'https://careers.tigeranalytics.com/'
export const PORTAL_URL = 'https://careers.tigeranalytics.com/tigeranalytics/'
export const COMPANY_CONFIG_URL = 'https://public.zwayam.com/data-service/v2/company/16201/careersite-configurations'
export const ROLE_DATA_URL = 'https://public.zwayam.com/jobs-service/v1/jobs/careersite'

const COMPANY_ID = '16201'
const PORTAL_DOMAIN = 'careers.tigeranalytics.com'
const TITLE = 'Current Job Openings at Tiger Analytics | Careers in Data &amp; AI'
const ACCESS_STATUSES = new Set([401, 402, 403, 406, 407, 429, 451])
const MAX_LISTING_PAGES = 50
const ROLE_FRAGMENT = /^https:\/\/careers\.tigeranalytics\.com\/#!\/job-view\/([a-z0-9-]{1,200}-\d{12,20})$/
const state = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const hasChallenge = html => /<title[^>]*>\s*(?:Just a moment|Access denied|Request unsuccessful|Attention required)|\bcf-chl-opt\b/i
  .test(html)

const publisherIdentity = (document, canonical) => {
  const heads = document.nodes(node => node.tag === 'head')
  if (heads.length !== 1) return false
  const title = document.nodes(node => node.tag === 'title', heads[0])
  if (title.length !== 1 || title[0].raw?.trim() !== TITLE) return false
  if (!canonical) return true
  const links = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical', heads[0])
  return links.length === 1 && links[0].attrs.href === canonical
}

const parseCards = (document, scope) => {
  const rows = document.nodes(node => document.hasClass(node, 'all-jobs-list-wrap'), scope)
  return rows.map(row => {
    const fields = name => document.nodes(node => document.hasClass(node, name), row).map(document.text)
    const [title, extraTitle] = fields('jobs-title')
    const [location, extraLocation] = fields('jobs-location')
    const links = document.nodes(node => node.tag === 'a' && node.attrs.href, row)
    const slug = links.length === 1 ? links[0].attrs.href.match(ROLE_FRAGMENT)?.[1] : null
    if (!title || extraTitle !== undefined || location !== 'India' || extraLocation !== undefined || !slug) return null
    if (/^aiml test$/i.test(title)) return null
    return { title, slug }
  })
}

export const readCurrentPublisher = html => {
  const document = readNativeDocument(html)
  const { nodes, text } = document
  const india = nodes(node => node.attrs.id === 'india')
  const config = nodes(node => node.tag === 'script' && node.attrs.id === 'custom-js-js-extra' && !node.attrs.src)
  const callers = nodes(node => node.tag === 'script' && !node.attrs.src
    && /\bfunction fetchTigerIndiaJobs\(page = 1, searchVal = ''\)/.test(node.raw ?? ''))
  if (!publisherIdentity(document, CAREER_PAGE_URL) || india.length !== 1 || config.length !== 1 || callers.length !== 1
    || !nodes(node => node.tag === 'h1' && text(node) === 'About Tiger Analytics').length) {
    throw new Error('Tiger Analytics current official careers publisher could not be verified')
  }
  const binding = config[0].raw.match(/^\s*var tigerAjax = (\{[^\r\n]+\});/m)
  const companyAction = /\$\.ajax\(\{\s*url:\s*tigerAjax\.ajax_url,\s*type:\s*'POST',\s*data:\s*\{\s*action:\s*'get_tiger_india_jobs',\s*page:\s*page,\s*title:\s*searchVal\s*\}/
  if (!binding || JSON.parse(binding[1]).ajax_url !== INDIA_LISTING_URL || !companyAction.test(callers[0].raw)
    || !/\$\('#india \.results'\)\.html\(response\)/.test(callers[0].raw)) {
    throw new Error('Tiger Analytics declared India listing read changed')
  }
  const cards = parseCards(document, india[0])
  if (!cards.some(Boolean)) throw new Error('Tiger Analytics careers publisher has no verified India role links')
  return cards
}

export const readIndiaListingPage = (html, page) => {
  const document = readNativeDocument(html)
  const { nodes, text, hasClass } = document
  const cards = parseCards(document)
  const pagination = nodes(node => node.attrs.id === 'career_in_pagination' && hasClass(node, 'career_pagination'))
  const counters = pagination.length === 1 ? nodes(node => hasClass(node, 'career_pagination_sec'), pagination[0]) : []
  const counter = counters.length === 1 && text(counters[0]).match(/^(\d+) of (\d+)$/)
  const totalPages = counter && Number(counter[2])
  if (!counter || Number(counter[1]) !== page || !Number.isSafeInteger(totalPages)
    || page > totalPages || totalPages > MAX_LISTING_PAGES || !cards.length || cards.length > 10
    || (page < totalPages && cards.length !== 10)) throw new Error('Tiger Analytics India pagination could not be verified')
  const next = nodes(node => hasClass(node, 'career_pagination_next'), pagination[0])
  if (page < totalPages ? next.length !== 1 || Number(next[0].attrs['data-page']) !== page + 1 : next.length !== 0) {
    throw new Error('Tiger Analytics India pagination next page does not match')
  }
  return { cards, totalPages }
}

const responseError = (page, message) => Object.assign(new Error(message + ' (HTTP ' + page.status + ')'), {
  status: page.status, accessChallenge: page.accessChallenge, retryAfter: page.headers['retry-after'] ?? null,
  ...(page.accessChallenge || ACCESS_STATUSES.has(page.status)
    ? { softFailure: true, abortRetries: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' } : {}),
})

const requireEntity = (page, mime) => {
  if (page.status !== 200 || !mime.test(page.headers['content-type'] ?? '')) {
    throw responseError(page, 'Tiger Analytics public entity unavailable')
  }
  return page.text
}

const portalProgram = html => {
  const document = readNativeDocument(html)
  const base = document.nodes(node => node.tag === 'base' && node.attrs.href)
  const programs = document.nodes(node => node.tag === 'script' && node.attrs.type === 'module'
    && /^main\.[a-f0-9]+\.js$/.test(node.attrs.src ?? ''))
  if (!publisherIdentity(document) || base.length !== 1 || base[0].attrs.href !== '/tigeranalytics/' || programs.length !== 1) {
    throw new Error('Tiger Analytics active career portal program could not be verified')
  }
  return new URL(programs[0].attrs.src, PORTAL_URL).href
}

function verifyRoleProtocol(javascript) {
  const binding = javascript.match(/const Qs=\{COMPANYID:"([A-Za-z0-9+=]+)",COMPANYURL:"[A-Za-z0-9+=]+",DOMAIN:"([^"]+)",APIENDPOINT:"([^"]+)",APIENDPOINTNEW:"([^"]+)"/)
  if (!binding || Buffer.from(binding[1], 'base64').toString('utf8') !== COMPANY_ID
    || binding[2] !== PORTAL_DOMAIN || binding[3] !== 'https://public.zwayam.com/' || binding[4] !== binding[3]
    || !javascript.includes('getCompanyConfigurationDetails:"data-service/v2/company/"')
    || !javascript.includes('getJobData:"jobs-service/v1/jobs/careersite"')
    || !javascript.includes('path:"jobview/:jobUrl"') || !javascript.includes('replace("#!/job-view","jobview")')
    || !javascript.includes('this.http.post(r,t,{headers:s})')) {
    throw new Error('Tiger Analytics native role protocol no longer matches the official portal')
  }
}

const verifiedCompany = config => {
  const company = config?.reponseObject?.company
  return config?.responseCode === 200 && String(company?.id) === COMPANY_ID
    && company.companyName === 'Tiger Analytics' && company.domainName === PORTAL_DOMAIN && company.careerSiteUrl === PORTAL_DOMAIN
}

const isoDate = timestamp => {
  if (!Number.isSafeInteger(timestamp) || timestamp < 1_000_000_000_000 || timestamp > 9_000_000_000_000) return null
  return new Date(timestamp).toISOString()
}

const nativeIndiaLocations = value => state(value).split(';').flatMap(part => {
  const label = part.trim()
  if (/(?:^|,)\s*India$/i.test(label)) {
    return [{ location: label, city: label === 'India' ? null : label.split(',')[0].trim() }]
  }
  // Older public roles use exact city names separated by periods or slashes.
  const cities = label.split(/[./]/).map(place => {
    const key = place.trim().toLowerCase()
    return Object.hasOwn(CANONICAL_CITIES, key) ? CANONICAL_CITIES[key] : null
  })
  return cities.every(city => city && !/^(?:none|remote)$/i.test(city))
    ? cities.map(city => ({ location: city + ', India', city })) : []
})

const readRole = (value, card, now) => {
  if (String(value.companyId) !== COMPANY_ID || (value.careerSiteUrl != null && value.careerSiteUrl !== PORTAL_DOMAIN)
    || value.jobUrl !== card.slug
    || state(value.jobTitle) !== card.title || !Number.isSafeInteger(value.id) || value.status !== 1
    || value.jobVisibiltyLevel !== 'N' || value.privateJobShare !== 'N') return null
  const description = [value.jobConfigurationData?.['Job Description'], value.longDescription]
    .map(extractActiveDescription).find(text => text && text.length >= 100)
  const workSites = nativeIndiaLocations(value.location)
  if (!description || !workSites.length) return null
  const locations = [...new Set(workSites.map(site => site.location))]
  const minimum = Number(value.minYrsOfExperience), maximum = Number(value.maxYrsOfExperience)
  const skillSet = typeof value.skillSet === 'string' ? value.skillSet.split(',') : value.skillSet
  return {
    department: state(value.department?.departmentName) || null,
    location: locations.join('; '), locations, city: workSites[0].city,
    requisitionId: value.jobCode == null ? null : String(value.jobCode),
    nativeJobId: String(value.id),
    experienceRequired: minimum > 0 && maximum >= minimum ? minimum + '-' + maximum + ' years' : null,
    requiredSkills: Array.isArray(skillSet) ? skillSet.map(state).filter(Boolean) : [],
    postingDate: isoDate(value.createdDate), closingDate: isoDate(value.endtDate),
    jobDescription: description, sourceDescription: description,
    sourceDetailComplete: true, sourceDetailVerifiedAt: now(),
  }
}

export async function runCurrentTigerAnalytics({
  maxPages, maxJobs, signal, fetchImpl = fetch, now = () => new Date().toISOString(), detailIntervalMs = 500,
}) {
  let lastDetailStart = -Infinity
  const read = async (url, request = { method: 'GET' }) => {
    const zwayam = url === COMPANY_CONFIG_URL || url === ROLE_DATA_URL
    if (url === ROLE_DATA_URL) {
      const spacing = lastDetailStart + detailIntervalMs - performance.now()
      if (spacing > 0) await delay(Math.ceil(spacing), undefined, { signal })
      lastDetailStart = performance.now()
    }
    const response = await boundedDeclaredPublicRead(url, {
      signal, request, timeoutMs: 15000, overflowError: new Error('Tiger Analytics public response exceeded the byte limit'),
      fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
        headers: zwayam ? { Accept: 'application/json', Origin: new URL(PORTAL_URL).origin, Referer: PORTAL_ENTRY,
          ...(request.method === 'POST' ? { 'Content-Type': 'application/json' } : {}) }
          : { ...options.headers, Accept: target.endsWith('.js') ? 'application/javascript,text/javascript'
            : 'text/html,application/xhtml+xml,text/plain,*/*;q=0.1' },
      }),
    })
    const text = Buffer.from(response.bodyBase64, 'base64').toString('utf8')
    const accessChallenge = response.headers['cf-mitigated'] === 'challenge'
      || response.headers['x-amzn-waf-action'] === 'challenge' || hasChallenge(text)
    const page = { ...response, text, accessChallenge }
    if (accessChallenge || ACCESS_STATUSES.has(page.status) || page.url !== url) {
      throw responseError(page, 'Tiger Analytics public read stopped')
    }
    return page
  }
  const htmlType = /^text\/html\b/i
  const jsonType = /^application\/json\b/i
  const publisherCards = readCurrentPublisher(requireEntity(await read(CAREER_PAGE_URL), htmlType))
  const cards = new Map()
  let pagesFetched = 0, declaredPages, discarded = 0, listingIssue = null
  for (let page = 1; page <= Math.min(maxPages, MAX_LISTING_PAGES); page += 1) {
    try {
      const body = new URLSearchParams({ action: 'get_tiger_india_jobs', page: String(page), title: '' }).toString()
      const result = readIndiaListingPage(requireEntity(await read(INDIA_LISTING_URL, { method: 'POST', body }), htmlType), page)
      if (declaredPages != null && declaredPages !== result.totalPages) throw new Error('Tiger Analytics India page count changed')
      if (page === 1 && !publisherCards.some(card => card && result.cards.some(row => row?.slug === card.slug && row.title === card.title))) {
        throw new Error('Tiger Analytics India results disagree with the current official opening cards')
      }
      declaredPages = result.totalPages
      for (const card of result.cards) {
        if (!card || cards.has(card.slug)) discarded += 1
        else if (!maxJobs || cards.size < maxJobs) cards.set(card.slug, card)
      }
      pagesFetched += 1
      if (page === declaredPages || (maxJobs && cards.size >= maxJobs)) break
    } catch (error) {
      signal?.throwIfAborted()
      if (!pagesFetched) throw error
      listingIssue = error.message
      break
    }
  }

  let detailIssue = null, closed = 0
  const details = new Map()
  if (cards.size && !listingIssue) {
    try {
      const entry = await read(PORTAL_ENTRY)
      if (entry.status !== 301 || entry.headers.location !== PORTAL_URL) {
        throw responseError(entry, 'Tiger Analytics portal canonical route changed')
      }
      const program = portalProgram(requireEntity(await read(PORTAL_URL), htmlType))
      verifyRoleProtocol(requireEntity(await read(program), /(?:java|ecma)script\b/i))
      const config = JSON.parse(requireEntity(await read(COMPANY_CONFIG_URL), jsonType))
      if (!verifiedCompany(config)) throw new Error('Tiger Analytics native configuration does not match the official employer')
      for (const card of cards.values()) {
        const body = JSON.stringify({ jobUrl: card.slug, externalSource: 'CareerSite', campusUrl: 'empty', companyId: COMPANY_ID })
        const page = await read(ROLE_DATA_URL, { method: 'POST', body })
        if (page.status === 404 && jsonType.test(page.headers['content-type'] ?? '')
          && JSON.parse(page.text).message === 'This job is no longer accepting applications.') {
          closed += 1
          cards.delete(card.slug)
          continue
        }
        const role = readRole(JSON.parse(requireEntity(page, jsonType)), card, now)
        if (role) details.set(card.slug, role)
      }
    } catch (error) {
      signal?.throwIfAborted()
      detailIssue = error.message
    }
  }
  const jobs = [...details].map(([slug, detail]) => {
    const sourceUrl = PORTAL_URL + 'jobview/' + slug
    return {
      title: cards.get(slug).title, company: 'Tiger Analytics', country: 'India', source: 'tigeranalytics', jobId: slug,
      sourceUrl, applyUrl: sourceUrl, link: sourceUrl, scrapedAt: now(), sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      ...detail,
    }
  })
  const unresolved = cards.size - details.size
  const reason = [
    'Tiger Analytics official India listing was observed. Company-wide vacancy totals are unverified.',
    discarded ? discarded + ' unqualified or repeated publisher cards.' : null,
    closed ? closed + ' native roles were closed.' : null,
    unresolved ? unresolved + ' roles have incomplete native details.' : null,
    listingIssue ?? (pagesFetched < declaredPages ? 'India pagination was capped.' : null),
    detailIssue,
  ].filter(Boolean).join(' ')
  return attachInventoryEvidence(jobs, {
    status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched, reportedTotal: null, indiaFacetCount: null, verifiedAt: now(), reason,
  })
}
