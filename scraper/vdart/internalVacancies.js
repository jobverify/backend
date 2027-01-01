import { decodeHTML } from 'entities'
import { nativeDate, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { findExplicitNativeClosure } from '../../scraper-support/utils/sourceAvailability.js'

export const SOURCE = 'vdart'
export const COMPANY = 'VDart'
export const HOMEPAGE_URL = 'https://www.vdart.com/'
export const CAREERS_URL = HOMEPAGE_URL + 'careers/'
export const INTERNAL_ARCHIVE_URL = HOMEPAGE_URL + 'internal-vacancies/'
const WORDPRESS_COLLECTION = HOMEPAGE_URL + 'wp-json/wp/v2/job_listings'
const MAX_PAGES = 8
const MAX_RECORDS = 70
const EMPLOYER = 'VDart Inc'
const rolePath = /^\/internal-vacancies\/[a-z\d]+(?:-[a-z\d]+)*\/?$/
const words = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)
const ordered = rows => rows.toSorted((left, right) => left.id - right.id)
const terms = node => (node.attrs.rel || '').split(/\s+/)

const requireShape = (condition, message) => {
  if (!condition) throw Error(COMPANY + ' internal vacancies: ' + message)
}

const one = (rows, description) => {
  requireShape(rows.length === 1, 'missing or ambiguous ' + description)
  return rows[0]
}

const officialURL = (href, base = HOMEPAGE_URL) => {
  if (typeof href !== 'string' || !href || /[\s\\]/.test(href)) return null
  try {
    const url = new URL(href, base)
    return url.origin === new URL(HOMEPAGE_URL).origin && !url.username && !url.password && !url.hash ? url : null
  } catch { return null }
}

const roleIdentity = href => {
  const url = officialURL(href)
  return url && !url.search && rolePath.test(url.pathname) ? url.href.replace(/\/$/, '') : null
}

const publicPage = html => {
  const doc = readNativeDocument(html, { sourceRanges: true })
  requireShape(!doc.nodes(node => node.tag === 'base').length, 'unexpected page base URL')
  const head = one(doc.nodes(node => node.tag === 'head'), 'publisher page head')
  return { doc, head }
}

const requirePublisherLink = (html, pageURL, target, label) => {
  const { doc, head } = publicPage(html)
  const canonical = one(doc.nodes(node => node.tag === 'link' && terms(node).includes('canonical'), head), 'publisher canonical')
  requireShape(canonical.attrs.href === pageURL, 'publisher canonical changed')
  requireShape(doc.nodes(node => node.tag === 'a' && doc.text(node) === label
    && officialURL(node.attrs.href, pageURL)?.href === target).length, 'current publisher handoff missing')
}

const archivePage = (html, pageURL, pageNumber) => {
  const { doc } = publicPage(html)
  const roster = one(doc.nodes(node => node.tag === 'ul' && doc.hasClass(node, 'job-listing-archive-list')), 'internal vacancy list')
  const cards = doc.nodes(node => node.tag === 'li' && doc.hasClass(node, 'job-listing-archive-list-item'), roster)
  const rows = cards.map(card => {
    const article = one(doc.nodes(node => node.tag === 'article', card), 'vacancy card')
    const id = Number(/^job-listing-([1-9]\d*)$/.exec(article.attrs.id || '')?.[1])
    const employer = one(doc.nodes(node => doc.hasClass(node, 'job-listing-label'), article), 'card employer')
    const anchor = one(doc.nodes(node => node.tag === 'a' && roleIdentity(officialURL(node.attrs.href, pageURL)?.href), article), 'card role link')
    const code = doc.nodes(node => doc.hasClass(node, 'job-listing-code'), article).map(doc.text).filter(Boolean)
    requireShape(Number.isSafeInteger(id) && doc.text(employer) === EMPLOYER && code.length <= 1 && doc.text(anchor), 'vacancy card identity changed')
    return { id, title: doc.text(anchor), url: officialURL(anchor.attrs.href, pageURL).href, code: code[0] ?? null }
  })
  const nextLinks = doc.nodes(node => (node.tag === 'link' || node.tag === 'a')
    && (terms(node).includes('next') || doc.hasClass(node, 'next') && doc.hasClass(node, 'page-numbers')))
  const expected = INTERNAL_ARCHIVE_URL + 'page/' + (pageNumber + 1) + '/'
  requireShape(nextLinks.every(node => officialURL(node.attrs.href, pageURL)?.href === expected), 'unexpected archive continuation')
  return { rows, next: nextLinks.length ? expected : null }
}

const collectionReference = (record, kind) => record?._links?.[kind]?.length === 1 ? record._links[kind][0].href : null

const wordpressIdentity = record => {
  const id = record?.id
  const title = words(decodeHTML(record?.title?.rendered || ''))
  requireShape(Number.isSafeInteger(id) && id > 0 && record.type === 'job_listings' && record.status === 'publish'
    && title && roleIdentity(record.link) && collectionReference(record, 'collection') === WORDPRESS_COLLECTION
    && collectionReference(record, 'self') === WORDPRESS_COLLECTION + '/' + id, 'WordPress role identity changed')
  const date = nativeDate(record.date_gmt && record.date_gmt + 'Z', { required: true })
  return { id, title, url: record.link, date: date.iso, dateRaw: record.date_gmt }
}

const checkDatesAndTitles = (row, record, page) => {
  requireShape(row.id === record.id && row.url === record.url && (row.title === record.title || row.code === record.title),
    'vacancy card and WordPress record disagree')
  requireShape(page.date === record.date, 'role and WordPress publication dates disagree')
}

const roleText = node => {
  if (typeof node === 'string') return decodeHTML(node)
  if (node.inert || ['script', 'form', 'style'].includes(node.tag)) return ''
  if (node.tag === 'br') return '\n'
  const content = node.children.map(roleText).join('')
  return /^(?:div|h[1-6]|li|p|section)$/.test(node.tag) ? '\n' + content + '\n' : content
}

const applications = (doc, scope, row) => doc.nodes(node => node.tag === 'a' && node.attrs.href
  && node.attrs['aria-disabled']?.toLowerCase() !== 'true', scope).flatMap(node => {
  const labels = [doc.text(node), node.attrs['aria-label'], ...doc.nodes(item => item.tag === 'img', node).map(item => item.attrs.alt)]
  if (!labels.some(label => /^(?:apply|apply now|apply for this (?:role|job))$/i.test(words(label)))) return []
  const href = node.attrs.href
  if (/^mailto:[a-z\d._+-]+@vdartinc\.com$/i.test(href)) return [{ kind: 'employer-email', href }]
  if (/^https:\/\/cta-redirect\.hubspot\.com\/cta\/redirect\/8713296\/[a-f0-9-]{36}$/.test(href))
    return [{ kind: 'shared-employer-cta', href }]
  const link = officialURL(href, row.url)
  if (link && !link.search && link.href === roleIdentity(row.url) + '/apply/') return [{ kind: 'role-application-page', href: link.href }]
  return []
})

const readRole = (html, row) => {
  const { doc, head } = publicPage(html)
  const nativeURL = WORDPRESS_COLLECTION + '/' + row.id
  const alternate = one(doc.nodes(node => node.tag === 'link' && node.attrs.type === 'application/json'
    && terms(node).includes('alternate'), head), 'advertised WordPress role record')
  requireShape(alternate.attrs.href === nativeURL, 'role WordPress link differs from its archive ID')
  const structured = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
    try {
      const model = JSON.parse(node.raw)
      return Array.isArray(model['@graph']) ? model['@graph'] : [model]
    } catch { return [] }
  })
  const page = one(structured.filter(node => node?.['@type'] === 'WebPage'
    && roleIdentity(node.url) && roleIdentity(node.url) === roleIdentity(row.url)), 'role publication metadata')
  const date = nativeDate(page.datePublished?.replace(/\+00:00$/, 'Z'), { required: true }).iso
  const scope = one(doc.nodes(node => doc.hasClass(node, 'elementor-location-single') && doc.hasClass(node, 'job_listings')
    && doc.hasClass(node, 'post-' + row.id) && doc.hasClass(node, 'status-publish')), 'published vacancy content')
  requireShape(doc.nodes(node => /^h[1-4]$/.test(node.tag) && doc.text(node) === row.title, scope).length, 'role title differs from its archive card')
  const heading = one(doc.nodes(node => /^h[1-4]$/.test(node.tag) && doc.text(node) === 'Job Description', scope), 'job description heading')
  const editors = doc.nodes(node => node.attrs['data-widget_type'] === 'text-editor.default' && node.sourceStart >= heading.sourceEnd, scope)
  const lines = editors.flatMap(node => roleText(node).split('\n').map(words).filter(Boolean))
  const description = lines.filter(line => !/^apply(?: now)?$/i.test(line)).join('\n')
  requireShape(description.length >= 100, 'full vacancy description unavailable')
  const locationLabels = lines.flatMap(line => {
    const match = /^(?:job )?location\s*:\s*(.+)$/i.exec(line)
    return match ? [match[1]] : []
  })
  const locations = [...new Set(locationLabels)]
  const location = locations.length === 1 ? locations[0] : null
  // The trainee card spells out India separately from its role's Trichy worksite field.
  const country = nativeLocationCountryName(location)
    || (location === 'Trichy' && /\s-\sIndia$/i.test(row.title) ? 'India' : null)
  const found = [...new Map(applications(doc, scope, row).map(action => [action.href, action])).values()]
  const application = found.length === 1 ? found[0] : null
  return { date, nativeURL, location, country, application, description, explicitlyClosed: findExplicitNativeClosure(lines) !== null }
}

const distinct = rows => new Set(rows.map(row => row.id)).size === rows.length
  && new Set(rows.map(row => roleIdentity(row.url))).size === rows.length

export async function collectInternalVacancies({ fetchImpl = globalThis.fetch, signal, requestIntervalMs = 1000,
  onPublisherCareers } = {}) {
  requireShape(fetchImpl !== globalThis.fetch || requestIntervalMs >= 1000, 'invalid request interval')
  const allowed = new Set([HOMEPAGE_URL, CAREERS_URL, INTERNAL_ARCHIVE_URL])
  const headers = new Map()
  const transport = createBoundedPublicCareerTransport({
    source: SOURCE, signal, requestIntervalMs,
    allowedURL: (url, method) => method === 'GET' && allowed.has(url),
    fetchImpl: async (url, options) => {
      const response = await fetchImpl(url, options)
      if (url === WORDPRESS_COLLECTION || url.startsWith(WORDPRESS_COLLECTION + '?')) headers.set(url, response.headers)
      return response
    },
  })
  const { fetchText, fetchJson } = transport
  const readArchive = async () => {
    const rows = []
    let page = 0
    let url = INTERNAL_ARCHIVE_URL
    while (url) {
      requireShape(++page <= MAX_PAGES, 'archive pagination bound exceeded')
      allowed.add(url)
      const snapshot = archivePage(await fetchText(url), url, page)
      rows.push(...snapshot.rows)
      requireShape(rows.length <= MAX_RECORDS, 'archive record bound exceeded')
      url = snapshot.next
    }
    requireShape(rows.length && distinct(rows), 'empty or duplicate archive vacancy identities')
    return { rows: ordered(rows), pages: page }
  }
  const readWordPress = async () => {
    const rows = []
    let page = 0
    let url = WORDPRESS_COLLECTION
    let total = null
    let pages = null
    while (url) {
      requireShape(++page <= MAX_PAGES, 'WordPress pagination bound exceeded')
      allowed.add(url)
      const payload = await fetchJson(url)
      const count = headers.get(url).get('x-wp-total')
      const pageCount = headers.get(url).get('x-wp-totalpages')
      requireShape(/^[1-9]\d*$/.test(count || '') && /^[1-9]\d*$/.test(pageCount || '')
        && Number(count) <= MAX_RECORDS && Number(pageCount) <= MAX_PAGES
        && (total === null || total === Number(count) && pages === Number(pageCount)), 'WordPress collection totals changed or unavailable')
      total = Number(count)
      pages = Number(pageCount)
      requireShape(page <= pages && Array.isArray(payload) && payload.length && rows.length + payload.length <= total,
        'WordPress collection page contradicts its totals')
      rows.push(...payload.map(wordpressIdentity))
      const next = [...(headers.get(url).get('link') || '').matchAll(/<([^>]+)>\s*;\s*rel="?next"?(?=[\s,;]|$)/ig)].map(match => match[1])
      const expected = WORDPRESS_COLLECTION + '?page=' + (page + 1)
      requireShape(page < pages ? next.length === 1 && next[0] === expected : next.length === 0,
        'WordPress collection continuation missing or changed')
      url = next[0]
    }
    requireShape(page === pages && rows.length === total && distinct(rows), 'WordPress collection inventory incomplete')
    return { rows: ordered(rows), pages }
  }
  try {
    requirePublisherLink(await fetchText(HOMEPAGE_URL), HOMEPAGE_URL, CAREERS_URL, 'Careers')
    const careersPage = await fetchText(CAREERS_URL)
    requirePublisherLink(careersPage, CAREERS_URL, INTERNAL_ARCHIVE_URL, 'View our current vacancies')
    onPublisherCareers?.(careersPage)
    const archive = await readArchive()
    const readRolePage = async row => {
      allowed.add(row.url)
      return readRole(await fetchText(row.url), row)
    }
    const first = archive.rows[0]
    const firstRole = await readRolePage(first)
    allowed.add(firstRole.nativeURL)
    const seed = await fetchJson(firstRole.nativeURL)
    checkDatesAndTitles(first, wordpressIdentity(seed), firstRole)
    const collection = await readWordPress()
    requireShape(collection.rows.length === archive.rows.length, 'archive and WordPress collection counts disagree')
    const observed = new Date().toISOString()
    const reviewed = []
    const jobs = []
    for (const [index, row] of archive.rows.entries()) {
      const role = index === 0 ? firstRole : await readRolePage(row)
      const record = collection.rows[index]
      checkDatesAndTitles(row, record, role)
      const state = role.explicitlyClosed ? 'closed' : !role.country ? 'unknown-worksite'
        : !role.application ? 'unknown-application' : 'listed'
      reviewed.push({ ...row, date: record.date, location: role.location, country: role.country, application: role.application, state })
      if (state !== 'listed' || role.country !== 'India') continue
      jobs.push({
        source: SOURCE, company: COMPANY, nativeEmployer: EMPLOYER, jobId: String(row.id), requisitionId: row.code, title: row.title,
        location: role.location === 'Trichy' ? 'Trichy, India' : role.location, country: role.country,
        sourceUrl: row.url, link: row.url, applyUrl: role.application.kind === 'shared-employer-cta' ? row.url : role.application.href,
        sourceApplicationEvidence: { ...role.application, applicationLandingPageFetched: false },
        postingDate: record.date, postedAt: record.date, sourceNativePostingDate: record.dateRaw, sourcePostingDateIsExact: true,
        sourceDescription: role.description, jobDescription: role.description, sourceDetailComplete: true,
        sourceListingComplete: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt: observed,
      })
    }
    requireShape(same(archive, await readArchive()) && same(collection, await readWordPress()), 'vacancy inventory changed during collection')
    requirePublisherLink(await fetchText(CAREERS_URL), CAREERS_URL, INTERNAL_ARCHIVE_URL, 'View our current vacancies')
    transport.signal.throwIfAborted()
    attachSourceObservationEvidence(jobs, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: reviewed.length,
      observedVacancyCount: reviewed.length, sourceScopeComplete: false,
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      ...jobs.nativeCollectionEvidence, archivePages: archive.pages, wordpressPages: collection.pages,
      rows: reviewed, internalDirectoryReconciled: true, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', firstParty: true, surface: INTERNAL_ARCHIVE_URL, lifecycleCleanupAllowed: false,
      listingComplete: false, pagesFetched: archive.pages + collection.pages, verifiedAt: new Date().toISOString(),
      reason: 'internal-vacancy-directory-reconciled;separate-staffing-channel-scope-unverified',
    })
  } finally {
    transport.close()
  }
}
