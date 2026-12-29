import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { qualifiedFirstPartyHTML } from '../../scraper-support/native-sources/firstPartyNativeHtml.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { MAINTEC_TECHNOLOGIES_CATALOG } from './catalog.js'

const { source, companyCareerPage, homepageUrl, jobsApiUrl } = MAINTEC_TECHNOLOGIES_CATALOG
const origin = new URL(homepageUrl).origin
const apiIndexUrl = new URL('/wp-json/', homepageUrl).href
const collectionRoute = '/wp/v2/awsm_job_openings'
const accessStatuses = new Set([401, 403, 429, 451])
const jobPath = /^\/jobs\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Vercel Security Checkpoint|Access denied|Attention required|Verify you are human)/i
const loginLocation = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const userAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

function need(ok, message) {
  if (!ok) throw firstPartyFailure(source, message)
}

function one(nodes, label) {
  need(nodes.length === 1, `Missing or ambiguous ${label}`)
  return nodes[0]
}

function firstPartyPage(html, url) {
  return qualifiedFirstPartyHTML(html, url, message => firstPartyFailure(source, message))
}

function ownUrl(href) {
  if (typeof href !== 'string' || !URL.canParse(href)) return null
  const parsed = new URL(href)
  return parsed.origin === origin && !parsed.username && !parsed.password && !parsed.hash ? parsed : null
}

function archive(html) {
  const { raw, title } = firstPartyPage(html, companyCareerPage)
  need(title === 'Job Openings \u2013 Maintec', 'Current jobs archive publisher title changed')
  const { hasClass } = raw
  const listing = one(raw.nodes(node => node.tag === 'div' && hasClass(node, 'awsm-job-listings')), 'AWSM listing')
  const items = raw.nodes(node => node.tag === 'div' && hasClass(node, 'awsm-job-listing-item'), listing)
  const pageSize = Number(listing.attrs['data-listings'])
  need(Number.isSafeInteger(pageSize) && pageSize > 0 && pageSize <= 10
    && items.length > 0 && items.length <= pageSize, 'Current archive card count or capacity changed')
  const keys = new Set()
  const cards = items.map(item => {
    const id = Number(/^awsm-grid-item-(\d+)$/.exec(item.attrs.id ?? '')?.[1])
    const heading = one(raw.nodes(node => node.tag === 'h2' && hasClass(node, 'awsm-job-post-title'), item), 'job-card title')
    const anchor = one(raw.nodes(node => node.tag === 'a' && hasClass(node, 'awsm-job-item'), item), 'job-card link')
    const label = raw.text(heading)
    const url = ownUrl(anchor.attrs.href)
    const expired = hasClass(item, 'awsm-job-expired-item')
    need(Number.isSafeInteger(id) && id > 0 && !keys.has(id) && label && url, 'Archive card identity changed')
    need(expired ? url.pathname === '/' && url.search === `?post_type=awsm_job_openings&p=${id}`
      : jobPath.test(url.pathname) && !url.search, 'Archive card URL conflicts with its native state')
    keys.add(id)
    return { id, title: label, url: url.href, expired }
  })
  need(new Set(cards.map(card => card.url)).size === cards.length, 'Archive role URLs are duplicated')
  const controls = raw.nodes(node => node.tag === 'a' && hasClass(node, 'awsm-load-more-btn'), listing)
  need(controls.length <= 1 && controls.every(node => node.attrs.href === '#' && node.attrs['data-page'] === '1'
    && raw.text(node) === 'Load more'), 'Archive continuation declaration changed')
  return { cards, pageSize, hasLoadMore: controls.length === 1 }
}

function roleDetail(html, card) {
  const { raw, head, title } = firstPartyPage(html, card.url)
  const { hasClass } = raw
  need(title === `${card.title} \u2013 Maintec`, 'Role-detail page title disagrees with the archive')
  const article = one(raw.nodes(node => node.tag === 'article' && node.attrs.id === `post-${card.id}`
    && hasClass(node, 'type-awsm_job_openings') && hasClass(node, 'status-publish')), 'published role article')
  const heading = one(raw.nodes(node => node.tag === 'h1' && hasClass(node, 'entry-title'), article), 'role-detail heading')
  need(raw.text(heading) === card.title, 'Role heading disagrees with the current archive')
  const index = one(raw.nodes(node => node.tag === 'link' && node.attrs.rel === 'https://api.w.org/', head), 'WordPress REST discovery')
  const alternate = one(raw.nodes(node => node.tag === 'link' && node.attrs.rel === 'alternate'
    && node.attrs.type === 'application/json', head), 'role JSON declaration')
  need(index.attrs.href === apiIndexUrl && alternate.attrs.href === `${jobsApiUrl}/${card.id}`, 'Role REST authority or ID changed')

  const content = one(raw.nodes(node => node.tag === 'div' && hasClass(node, 'awsm-job-entry-content'), article), 'owned role criteria')
  const specifications = one(raw.nodes(node => node.tag === 'div' && hasClass(node, 'awsm-job-specifications-row'), article),
    'owned role specifications')
  const criteria = raw.text(content)
  need(criteria.length >= 100 && !/\b(?:this job has expired|this role is no longer available)\b/i.test(criteria), 'Current role criteria or active state changed')
  need(!raw.text(specifications) && !/\b(?:worksite|job location|work country|based in|India|Bengaluru|Bangalore)\b|\blocation\s*[:-]/i.test(criteria)
    && raw.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json'
      && /\bJobPosting\b/.test(node.raw ?? '')).length === 0,
  'Role detail now contains a worksite or job schema requiring qualification')
  return { ...card, criteria, usEasternHours: /US Eastern(?: Time Zone)?(?: business)? hours/i.test(criteria),
    workFromHome: /\bWork mode\s*[-:]\s*#?WFH\b/i.test(criteria) }
}

function nativeDate(value) {
  need(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value + 'Z')), 'Missing or invalid original WordPress date')
  const date = new Date(value + 'Z').toISOString()
  need(date === value + '.000Z', 'Invalid original WordPress calendar date')
  return date
}

function activeText(html) {
  const document = readNativeDocument(html)
  return document.text(document.nodes(node => node.tag === 'root')[0])
}

function nativeCollection(response, roles) {
  const { headers, body } = response
  const rows = JSON.parse(body)
  need(Array.isArray(rows) && rows.length === roles.length && rows.length > 0
    && headers['x-wp-total'] === String(rows.length) && headers['x-wp-totalpages'] === '1'
    && !/\brel\s*=\s*"?next\b/i.test(headers.link ?? ''), 'Published native collection count or continuation changed')
  return rows.map((row, index) => {
    const detail = roles[index]
    need(row?.id === detail.id && row.type === 'awsm_job_openings' && row.status === 'publish'
      && row.link === detail.url && typeof row.title?.rendered === 'string' && activeText(row.title.rendered) === detail.title,
    'Native published record identity disagrees with the active archive and role page')
    need(row.content?.protected === false && typeof row.content.rendered === 'string'
      && activeText(row.content.rendered) === detail.criteria && row.meta?.awsm_job_expiry === '',
    'Native published record criteria or expiry changed')
    need(![row, row.meta].some(model => Object.keys(model).some(key => /(?:job_)?(?:locations?|country|worksite)$/i.test(key)
      && model[key] != null && model[key] !== '')), 'Native record now includes a worksite requiring qualification')
    return { ...detail, postedAt: nativeDate(row.date_gmt), lastModifiedAt: nativeDate(row.modified_gmt) }
  })
}

export async function runCurrentMaintec({ fetchImpl = globalThis.fetch, signal, now = () => new Date().toISOString() } = {}) {
  const allowed = new Set([companyCareerPage, apiIndexUrl, jobsApiUrl])
  const receipts = []
  const read = async (url, format = 'html') => {
    signal?.throwIfAborted()
    need(allowed.has(url) && receipts.length < 15, 'Unbound public document or read budget exceeded')
    const response = await boundedDeclaredPublicGet(url, {
      signal, timeoutMs: 15000, overflowError: firstPartyFailure(source, 'Public document exceeds the byte budget'),
      fetchImpl: (target, init) => fetchImpl(target, { ...init, credentials: 'omit', cache: 'no-store', headers: {
        'User-Agent': userAgent, Accept: format === 'json' ? 'application/json,*/*;q=0.8' : 'text/html,application/xhtml+xml,*/*;q=0.8',
      } }),
    })
    const bytes = Buffer.from(response.bodyBase64, 'base64')
    receipts.push({ url, finalUrl: response.url, status: response.status, bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex') })
    const challenge = ['cf-mitigated', 'x-amzn-waf-action', 'x-vercel-mitigated']
      .some(header => response.headers[header]?.trim().toLowerCase() === 'challenge')
      || challengeTitle.test(bytes.subarray(0, 16384).toString('utf8'))
    const login = response.status >= 300 && response.status < 400 && loginLocation.test(response.headers.location ?? '')
    if (challenge || login || accessStatuses.has(response.status)) {
      throw firstPartyFailure(source, 'The current Maintec publisher refused public access', {
        status: response.status, failureKind: 'blocked_or_access_denied', sourceScopeComplete: false,
      })
    }
    const expectedMime = format === 'json' ? /^application\/json(?:;|$)/i : /^text\/html(?:;|$)/i
    need(response.url === url && response.status === 200 && expectedMime.test(response.headers['content-type'] ?? ''),
      'Current original response URL, HTTP status or MIME changed')
    return { body: new TextDecoder('utf-8', { fatal: true }).decode(bytes), headers: response.headers }
  }

  try {
    const opening = archive((await read(companyCareerPage)).body)
    const active = opening.cards.filter(card => !card.expired)
    need(active.length > 0, 'No qualified positive active archive entries')
    const details = []
    for (const card of active) {
      allowed.add(card.url)
      details.push(roleDetail((await read(card.url)).body, card))
    }
    const index = JSON.parse((await read(apiIndexUrl, 'json')).body)
    const endpoints = index.routes?.[collectionRoute]?.endpoints
    need(index.name === 'Maintec' && index.url === origin && index.home === origin && Array.isArray(endpoints)
      && endpoints.some(endpoint => endpoint.methods?.includes('GET') && endpoint.args?.context?.default === 'view'),
    'The declared Maintec anonymous REST collection has changed')
    const published = nativeCollection(await read(jobsApiUrl, 'json'), details)
    const closing = archive((await read(companyCareerPage)).body)
    const closingPublished = nativeCollection(await read(jobsApiUrl, 'json'), details)
    need(JSON.stringify(opening) === JSON.stringify(closing) && JSON.stringify(published) === JSON.stringify(closingPublished),
      'Closing archive roster or current published role records changed')

    const jobs = []
    const observations = { source, recordKind: 'mixed', observedRecordCount: opening.cards.length,
      observedVacancyCount: published.length, sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null }
    attachSourceObservationEvidence(jobs, observations)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      ...observations, receipts, archiveCards: opening.cards, closingReconciled: true, hasLoadMore: opening.hasLoadMore,
      expiredArchiveCount: opening.cards.length - published.length, lifecycleCleanupAllowed: false,
      roleHolds: published.map(({ criteria, ...record }) => ({ ...record, criteriaLength: criteria.length,
        worksite: null, reason: 'worksite-unverified' })),
    } })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface: companyCareerPage, firstParty: true, listingComplete: false,
      lifecycleCleanupAllowed: false, pagesFetched: receipts.length, reportedTotal: published.length,
      indiaFacetCount: null, verifiedAt: now(), reason: 'maintec-published-roles-have-unverified-worksites',
    })
  } catch (error) {
    signal?.throwIfAborted()
    error.sourceAudit = { source, receipts, sourceScopeComplete: false, lifecycleCleanupAllowed: false }
    throw error
  }
}
