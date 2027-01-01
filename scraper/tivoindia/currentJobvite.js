import { createHash } from 'node:crypto'
import { isDeepStrictEqual as equal } from 'node:util'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { hasPublisherLink } from '../../scraper-support/native-sources/currentPublisherHandoff.js'
import { nativeCountryName, nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { recruitmentJobPostings } from '../../scraper-support/utils/verifiedRecruitment.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const HOME = 'https://www.tivo.com/'
export const PUBLISHER_ALIAS = 'https://www.xperi.com/careers/'
export const PUBLISHER = 'https://xperi.com/careers/'
export const OPEN_POSITIONS = 'https://xperi.com/careers/open-positions/'
export const BOARD = 'https://jobs.jobvite.com/xperi'
const rosterURLs = [BOARD, BOARD + '/jobs', BOARD + '/jobs/alljobs']
const loader = 'https://jobs.jobvite.com/__assets__/scripts/careersite/public/iframe.js'
const loaderSHA = 'ddd9d0edf5df5da857325d4e4424015d255cae3627008dabf41544828d273530'
const source = 'tivoindia'

const need = (ok, message) => {
  if (!ok) throw Error('TiVo India Jobvite: ' + message)
}
const one = (values, label) => {
  need(values.length === 1, 'missing or ambiguous ' + label)
  return values[0]
}
const compact = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const target = (href, from) => URL.canParse(href, from) ? new URL(href, from).href : null

function publisherDocument(html, url, title) {
  const doc = readNativeDocument(html)
  const { titles } = activeHead(html)
  need(!doc.nodes(node => node.tag === 'base').length && titles.length === 1
    && title.test(titles[0])
    && equal(doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href), [url]),
  'publisher page identity changed')
  return doc
}

function roster(html, url) {
  const doc = readNativeDocument(html)
  const roles = doc.nodes(node => node.tag === 'ul' && doc.hasClass(node, 'jv-job-list'))
  need(!doc.nodes(node => node.tag === 'base').length
    && doc.nodes(node => /^h[1-3]$/.test(node.tag) && doc.text(node) === 'Open Positions').length === 1
    && hasPublisherLink(doc, url, BOARD + '/jobs', /^Xperi Careers$/i)
    && roles.length > 0, 'Xperi Jobvite roster identity changed')
  const next = doc.nodes(node => ['a', 'button'].includes(node.tag) && (
    (node.attrs.rel || '').split(/\s+/).includes('next')
    || /^(?:next(?: page)?|load more|(?:show|view) more (?:jobs|positions|openings))$/i
      .test(doc.text(node) || node.attrs['aria-label'] || '')
  ))
  need(next.length === 0, 'unreviewed Jobvite pagination changed')
  const rows = roles.flatMap(list => doc.nodes(node => node.tag === 'li', list).map(card => {
    const link = one(doc.nodes(node => node.tag === 'a' && node.attrs.href, card), 'vacancy link')
    const roleURL = target(link.attrs.href, url)
    const id = roleURL?.startsWith(BOARD + '/job/') && roleURL.slice((BOARD + '/job/').length)
    const title = doc.text(one(doc.nodes(node => doc.hasClass(node, 'jv-job-list-name'), card), 'vacancy title'))
    const req = /^\(Req\. #(\d+)\)$/.exec(doc.text(one(doc.nodes(node => doc.hasClass(node, 'jv-job-id'), card), 'vacancy requisition')))?.[1]
    const location = doc.text(one(doc.nodes(node => doc.hasClass(node, 'jv-job-list-location'), card), 'vacancy location'))
    need(typeof id === 'string' && /^[a-z\d]{6,24}$/i.test(id) && title && req && location, 'invalid vacancy identity')
    return { id, req, title, location, url: roleURL }
  }))
  need(rows.length > 0 && rows.length <= 60 && ['id', 'req'].every(field => new Set(rows.map(row => row[field])).size === rows.length),
    'empty, excessive or duplicate vacancy rows')
  const advertised = doc.nodes(node => node.tag === 'a' && node.attrs.href)
    .map(node => target(node.attrs.href, url)).filter(link => link?.startsWith(BOARD + '/job/'))
  need(advertised.every(link => rows.some(row => row.url === link)), 'unmapped public vacancy link')
  return rows.toSorted((a, b) => a.id.localeCompare(b.id, 'en-US'))
}

const statedBrand = name => /^TiVo(?: India)?(?: (?:Private Limited|Pvt\.? Ltd\.?|Corporation|Inc\.?))?$/i.test(name)

export function readTiVoRole(html, row) {
  const doc = readNativeDocument(html)
  need(!doc.nodes(node => node.tag === 'base').length, 'unexpected job page base URL')
  const posting = one(recruitmentJobPostings(doc), 'owned JobPosting')
  const organization = compact(typeof posting.hiringOrganization === 'string' ? posting.hiringOrganization : posting.hiringOrganization?.name)
  const id = typeof posting.identifier === 'string' ? posting.identifier : posting.identifier?.value
  need(id === row.id && compact(posting.title) === row.title && (/^Xperi(?: Inc\.?)?$/i.test(organization) || statedBrand(organization))
    && doc.nodes(node => node.tag === 'h2' && doc.text(node) === row.title).length === 1, 'job title, employer or public ID changed')

  const meta = doc.text(one(doc.nodes(node => doc.hasClass(node, 'jv-job-detail-meta')), 'role requisition and worksite'))
  need(meta.includes('(Req. #' + row.req + ')'), 'role requisition differs from its roster row')
  const typed = Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation]
  const places = typed.map(item => {
    const address = item?.address
    const rawCountry = typeof address?.addressCountry === 'string' ? address.addressCountry : address?.addressCountry?.name
    return { country: nativeCountryName(rawCountry), city: compact(address?.addressLocality), region: compact(address?.addressRegion) }
  })
  need(places.length > 0 && places.every(place => place.country), 'owned posting worksite is unresolved')
  const multiple = /^(\d+) Locations$/i.exec(row.location)
  const agrees = row.location === places[0].country || row.location === [places[0].city, places[0].region].filter(Boolean).join(', ')
  need(multiple ? Number(multiple[1]) === places.length : places.length === 1 && agrees && meta.includes(row.location),
    'roster and owned worksites disagree')

  const detail = one(doc.nodes(node => doc.hasClass(node, 'jv-job-detail-description')), 'owned visible job description')
  const description = extractActiveDescription(posting.description)
  const visibleDescription = doc.text(detail)
  const sectionHeadings = doc.nodes(node => node.tag === 'h3' && doc.text(node) === 'Description', detail)
  need(description && (visibleDescription === description
    || sectionHeadings.length === 1 && visibleDescription === 'Description ' + description), 'full public job descriptions disagree')
  const applyURL = row.url + '/apply'
  need(hasPublisherLink(doc, row.url, applyURL, /^Apply(?: Now)?$/i), 'owned role application entry is missing')
  const postedAt = nativeDate(posting.datePosted, { required: true })
  const closes = nativeDate(posting.validThrough)
  need(!closes.iso || closes.iso >= postedAt.iso, 'owned role expiry precedes its original posting')

  return { organization, brandNamed: statedBrand(organization), places, description, applyURL, postedAt, closes }
}

export async function collectTiVoJobvite(options = {}) {
  const candidates = new Set()
  const reader = createCurrentNativeReader(options, {
    source,
    admitted: [HOME, PUBLISHER_ALIAS, PUBLISHER, OPEN_POSITIONS, ...rosterURLs].map(url => [url, 'html']).concat([[loader, 'javascript']]),
    learnedURL: (url, kind) => kind === 'html' && candidates.has(url),
    redirects: [[PUBLISHER_ALIAS, 301, PUBLISHER]],
  })
  const html = async url => (await reader.read(url)).body
  const openingBoard = async () => {
    const rows = []
    for (const url of rosterURLs) rows.push(roster(await html(url), url))
    need(rows.slice(1).every(view => equal(view, rows[0])), 'public Jobvite roster views disagree')
    return rows[0]
  }

  try {
    const home = publisherDocument(await html(HOME), HOME, /^TiVo\b/)
    need(hasPublisherLink(home, HOME, PUBLISHER_ALIAS, /^Careers$/i)
      && home.nodes(node => node.tag === 'footer' && /Xperi Inc\./i.test(home.text(node))).length > 0,
    'TiVo homepage no longer delegates hiring to Xperi')
    need((await reader.read(PUBLISHER_ALIAS)).declaredTarget === PUBLISHER, 'the Xperi careers alias changed')
    const careers = publisherDocument(await html(PUBLISHER), PUBLISHER, /^Careers - Xperi$/)
    need(hasPublisherLink(careers, PUBLISHER, OPEN_POSITIONS, /^(?:Open Positions|View Openings|See Open Positions)$/i), 'Xperi’s public Open Positions link changed')
    const opening = publisherDocument(await html(OPEN_POSITIONS), OPEN_POSITIONS, /^Open Positions - Xperi$/)
    const embed = one(opening.nodes(node => opening.hasClass(node, 'jv-careersite')), 'corporate Jobvite embed')
    need(embed.attrs['data-careersite'] === 'xperi'
      && opening.nodes(node => node.tag === 'script' && target(node.attrs.src, OPEN_POSITIONS) === loader).length === 1,
    'Xperi Jobvite delegation changed')
    need(createHash('sha256').update(await html(loader)).digest('hex') === loaderSHA, 'unreviewed native Jobvite client')
    const initial = await openingBoard()
    const jobs = [], reviewed = [], held = []
    for (const row of initial) {
      candidates.add(row.url)
      reader.allow(row.url, 'html')
      const body = await html(row.url)
      let detail
      try { detail = readTiVoRole(body, row) }
      catch (error) { held.push({ id: row.id, req: row.req, title: row.title, reason: error.message }); continue }
      const india = detail.places.filter(place => place.country === 'India')
      reviewed.push({ id: row.id, req: row.req, title: row.title, nativeHiringOrganization: detail.organization,
        exactTiVoEmployer: detail.brandNamed, countries: [...new Set(detail.places.map(place => place.country))], postingDate: detail.postedAt.raw })
      if (!detail.brandNamed || !india.length) continue
      const locations = india.map(place => [place.city, place.region, place.country].filter(Boolean).join(', '))
      jobs.push({
        source, company: 'TiVo India', title: row.title, jobId: row.id, requisitionId: row.req,
        nativeHiringOrganization: detail.organization, sourceUrl: row.url, link: detail.applyURL, applyUrl: detail.applyURL,
        country: 'India', city: india[0].city || null, location: locations.join(' / '), locations,
        postingDate: detail.postedAt.raw, closingDate: detail.closes.raw, sourceClosingDateIsExact: detail.closes.exact,
        jobDescription: detail.description, sourceDescription: detail.description, sourceDetailComplete: true,
        sourceScopeComplete: false, sourceListingComplete: false, lifecycleCleanupAllowed: false,
        applicationVisited: false, scrapedAt: new Date().toISOString(),
      })
    }
    need(equal(initial, await openingBoard()), 'Xperi Jobvite roster changed during collection')
    reader.check()
    attachSourceObservationEvidence(jobs, {
      source, recordKind: 'vacancy-rows', observedRecordCount: initial.length, observedVacancyCount: initial.length, sourceScopeComplete: false,
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      ...jobs.nativeCollectionEvidence, source, sharedCareersSite: BOARD, sharedRosterReconciled: true,
      reviewed, held, reviewedParentIndiaRoles: reviewed.filter(role => !role.exactTiVoEmployer && role.countries.includes('India')).length,
      returnedTiVoIndiaRoles: jobs.length, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: 'coverage-gap', surface: BOARD, firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
      pagesFetched: rosterURLs.length * 2, verifiedAt: new Date().toISOString(),
      reason: 'shared-Xperi-roster-reconciled;exact-TiVo-recruitment-scope-unverified',
    })
  } finally { reader.close() }
}
