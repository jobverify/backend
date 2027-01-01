import { createHash } from 'node:crypto'
import { activeIframeSources, activeScripts, decodeNativeEntities, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createBoundedPublicCareerTransport } from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { nativeCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { parseWorkdayNativeLifecycleDate } from '../../scraper-support/myworkday/nativeLifecycleDates.js'
import { recruitmentJobPostings } from '../../scraper-support/utils/verifiedRecruitment.js'
import provider from './provider.js'

const home = provider.homepageUrl
const boardUrl = provider.companyCareerPage
const applyPage = new URL('apply-for-job/', home).href
const ajaxUrl = new URL('wp-admin/admin-ajax.php', home).href
const clientUrl = new URL('wp-content/plugins/wp-job-openings/assets/js/script.min.js?ver=4.3.3', home).href
const reviewedClient = '89e932617e43b97566242dc82194691c18707933d612c6e8a1b36f7f5c472704'
const tidy = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const hasClass = (node, name) => (node.attrs.class || '').split(/\s+/).includes(name)
const publishedAddress = value => decodeNativeEntities(tidy(value))
const continuationClass = 'awsm-jobs-pagination'

function need(value, reason) {
  if (!value) throw new Error('Marquistech current openings: ' + reason)
}

function only(nodes, label) {
  need(nodes.length === 1, 'expected one ' + label)
  return nodes[0]
}

function canonical(doc, expected) {
  const targets = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  need(targets.length > 0 && targets.every(url => url === expected), 'canonical identity changed')
}

function readCards(doc, container) {
  const rows = doc.nodes(node => hasClass(node, 'awsm-job-listing-item'), container)
  const cards = rows.map(row => {
    const id = /^awsm-grid-item-([1-9]\d*)$/.exec(row.attrs.id || '')?.[1]
    const link = only(doc.nodes(node => node.tag === 'a' && hasClass(node, 'awsm-job-item'), row), 'opening link')
    const url = new URL(link.attrs.href)
    const slug = /^\/openings\/([a-z0-9]+(?:-[a-z0-9]+)*)\/$/.exec(url.pathname)?.[1]
    need(id && slug && url.href === new URL('openings/' + slug + '/', home).href && !url.username && !url.password,
      'foreign or invalid opening link')
    const title = doc.text(only(doc.nodes(node => node.tag === 'h2' && hasClass(node, 'awsm-job-post-title'), link), 'opening title'))
    const location = doc.text(only(doc.nodes(node => hasClass(node, 'awsm-job-specification-job-location'), link), 'opening location'))
    need(title && location, 'opening title or worksite missing')
    return { id, slug, url: url.href, title, location }
  })
  need(doc.nodes(node => node.tag === 'a' && hasClass(node, 'awsm-job-item'), container).length === cards.length,
    'unmapped opening cards')
  return cards
}

function continuation(doc) {
  const controls = doc.nodes(node => hasClass(node, continuationClass))
  const nextLinks = doc.nodes(node => hasClass(node, 'awsm-load-more-btn'))
  need(controls.length <= 1 && nextLinks.length === controls.length
    && doc.nodes(node => ((node.attrs.rel || '').split(/\s+/).includes('next') || hasClass(node, 'page-numbers'))).length === 0,
    'unreviewed pagination control')
  if (!controls.length) return null
  const link = only(doc.nodes(node => node.tag === 'a' && hasClass(node, 'awsm-load-more-btn'), controls[0]), 'load-more link')
  need(doc.text(link) === 'Load more' && link.attrs.href === '#' && /^[1-9]\d*$/.test(link.attrs['data-page']),
    'unrecognized load-more link')
  return Number(link.attrs['data-page'])
}

function readBoard(html, url) {
  const doc = readNativeDocument(html)
  canonical(doc, url)
  need(activeIframeSources(html).length === 0, 'unrecognized embedded openings')
  const list = only(doc.nodes(node => hasClass(node, 'awsm-job-listings')), 'job listing container')
  const pageSize = list.attrs['data-listings']
  need(/^[1-9]\d*$/.test(pageSize) && Number(pageSize) <= 100
    && Object.keys(list.attrs).filter(name => name.startsWith('data-')).length === 1, 'unreviewed listing options')
  const cards = readCards(doc, list)
  const next = continuation(doc)
  need(cards.length > 0 && cards.length <= Number(pageSize) && (next === null || next === 1 && cards.length === Number(pageSize)),
    'opening card count or initial continuation changed')
  if (next !== null) {
    need(doc.nodes(node => node.tag === 'script' && node.attrs.src === clientUrl).length === 1, 'current pagination client missing')
    const declaration = only(activeScripts(html).map(text => /\bvar awsmJobsPublic = (\{[^\n]+\});/.exec(text)?.[1]).filter(Boolean),
      'public listing client settings')
    const settings = JSON.parse(declaration)
    const filter = only(doc.nodes(node => node.tag === 'form' && node.attrs.action === ajaxUrl), 'public listing filter')
    need(settings.ajaxurl === ajaxUrl && settings.job_id === '0' && !settings.is_tax_archive && !settings.is_search
      && filter.attrs.method?.toUpperCase() === 'POST'
      && doc.nodes(node => node.tag === 'input' && node.attrs.name === 'action' && node.attrs.value === 'jobfilter', filter).length === 1,
      'the public listing filter changed')
    for (const select of doc.nodes(node => node.tag === 'select', filter)) {
      const options = doc.nodes(node => node.tag === 'option', select)
      const selected = options.find(node => Object.hasOwn(node.attrs, 'selected')) ?? options[0]
      need(selected?.attrs.value === '', 'default roster carries an unreviewed filter')
    }
    need(doc.nodes(node => node.tag === 'input' && hasClass(node, 'awsm-job-search') && node.attrs.value, filter).length === 0,
      'default roster carries a search term')
  }
  return { cards, next, pageSize: Number(pageSize) }
}

export function readMarquisContinuation(html, page, pageSize) {
  const doc = readNativeDocument(html)
  const root = only(doc.nodes(node => node.tag === 'root'), 'continuation root')
  const children = root.children.filter(node => typeof node !== 'string' || node.trim())
  need(children.every(node => typeof node !== 'string' && node.tag === 'div'
    && (hasClass(node, 'awsm-job-listing-item') || hasClass(node, continuationClass))), 'unreviewed continuation markup')
  const cards = readCards(doc, root)
  const next = continuation(doc)
  need(cards.length > 0 && cards.length <= pageSize && (next === null || next === page + 1 && cards.length === pageSize),
    'unexpected continuation count or page')
  return { cards, next }
}

const addressesMatch = (a, b) => equal([...a].sort(), [...b].sort())

function worksite(address) {
  const india = /^(.+?)\s*\(IND\)$/i.exec(address)
  if (india) return { country: 'India', city: india[1].trim(), label: address }
  const [countryLabel, city] = address.split(/\s*\(/, 2)
  const country = nativeCountryName(countryLabel)
  need(country, 'unrecognized explicit worksite country')
  return { country, city: city?.replace(/\)\s*$/, '').trim() || null, label: address }
}

export function readMarquisRole(html, row, observedAt) {
  const doc = readNativeDocument(html)
  canonical(doc, row.url)
  const schema = only(recruitmentJobPostings(doc), 'native job posting')
  const heading = only(doc.nodes(node => node.tag === 'h1'), 'opening detail heading')
  need(schema.hiringOrganization?.name === 'Marquistech Pvt. Ltd.' && schema.hiringOrganization.sameAs === new URL(home).origin
    && tidy(decodeNativeEntities(schema.title)) === row.title && doc.text(heading) === row.title, 'opening title or employer changed')
  const block = only(doc.nodes(node => hasClass(node, 'awsm-job-content')), 'job content')
  const locations = doc.nodes(node => node.tag === 'a' && node.attrs.href?.startsWith(home + 'job-location/'), block).map(node => doc.text(node))
  const nativePlaces = Array.isArray(schema.jobLocation) ? schema.jobLocation : [schema.jobLocation]
  const addresses = nativePlaces.map(place => place?.['@type'] === 'Place' && typeof place.address === 'string'
    ? publishedAddress(place.address) : '')
  need(addresses.length > 0 && addresses.every(Boolean) && tidy(locations.join(' ')) === row.location
    && addressesMatch(locations, addresses), 'listing, detail and native worksites disagree')
  const worksites = addresses.map(worksite)
  const body = only(doc.nodes(node => node.tag === 'body'), 'native job page body')
  const form = only(doc.nodes(node => node.tag === 'form' && node.attrs.id === 'awsm-application-form'), 'role application form')
  const nativeId = only(doc.nodes(node => node.tag === 'input' && node.attrs.type === 'hidden' && node.attrs.name === 'awsm_job_id', form),
    'role application ID').attrs.value
  need(nativeId === row.id && (body.attrs.class || '').split(/\s+/).includes('postid-' + row.id)
    && form.attrs.method?.toLowerCase() === 'post' && (!form.attrs.action || form.attrs.action === row.url),
    'listing and role application identities disagree')
  const entry = only(doc.nodes(node => hasClass(node, 'awsm-job-entry-content'), block), 'authored role description')
  const description = extractActiveDescription(String(schema.description ?? '').replace(/\[\/?(?:vc_row|vc_column|vc_column_text)(?:\s[^\]]*)?\]/g, ''))
  need(description?.length >= 100 && description.replace(/\s/g, '') === doc.text(entry).replace(/\s/g, ''),
    'native and visible role descriptions disagree')
  const posted = parseWorkdayNativeLifecycleDate(schema.datePosted, { field: 'Marquistech posting date' })
  const closes = parseWorkdayNativeLifecycleDate(schema.validThrough, { field: 'Marquistech closing date' })
  need(posted.date && posted.date <= new Date(observedAt) && (!closes.date || closes.date >= posted.date),
    'role dates are unavailable or inconsistent')
  const india = worksites.filter(site => site.country === 'India').map(site => ({
    country: site.country, city: site.city, location: site.city ? site.city + ', India' : 'India',
  }))
  return {
    native: { id: row.id, title: row.title, worksiteCountries: worksites.map(site => site.country), postingDate: posted.raw },
    job: india.length ? {
      source: provider.source, company: provider.companyName, title: row.title, jobId: row.slug, requisitionId: null,
      sourceNativePostingId: row.id, nativeHiringOrganization: schema.hiringOrganization,
      country: 'India', city: india[0].city, location: india.map(place => place.location).join('; '), locations: india,
      sourceNativeWorksites: worksites, employmentType: schema.employmentType ?? null, sourceUrl: row.url,
      applyUrl: applyPage, link: applyPage, applicationUrlIsGeneric: true, nativeApplicationURL: row.url + '#awsm-application-form',
      postingDate: posted.raw, sourcePostingDateIsExact: posted.exact, closingDate: closes.raw, sourceClosingDateIsExact: closes.exact,
      jobDescription: description, sourceDescription: description, sourceNativeJobRecord: schema, sourceDetailComplete: true,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false, scrapedAt: observedAt,
    } : null,
  }
}

export async function collectCurrentMarquis({ fetchImpl, signal, requestIntervalMs, hasCompromisedSignal } = {}) {
  const allowed = new Set([home, applyPage, boardUrl, clientUrl])
  const advertisedRequests = new Set()
  const reader = createBoundedPublicCareerTransport({
    source: provider.source, fetchImpl, signal, requestIntervalMs, timeoutMs: 90000,
    allowedURL: (url, method, body) => method === 'GET' && allowed.has(url)
      || method === 'POST' && url === ajaxUrl && typeof body === 'string' && advertisedRequests.has(body),
  })
  const safeText = (body, label) => {
    need(!hasCompromisedSignal?.(body), 'unrelated career content on ' + label)
    return body
  }
  const readHtml = async url => safeText(await reader.fetchText(url), url)
  try {
    const company = readNativeDocument(await readHtml(home))
    canonical(company, home)
    need(company.nodes(node => node.tag === 'a' && node.attrs.href === applyPage && /Apply for Job/i.test(company.text(node))).length,
      'current homepage recruiting link missing')
    const readRoster = async () => {
      const first = readBoard(await readHtml(applyPage), applyPage)
      const mirror = readBoard(await readHtml(boardUrl), boardUrl)
      need(equal(first, mirror), 'publisher listing pages disagree')
      if (first.next !== null) {
        const script = await reader.fetchScript(clientUrl)
        need(createHash('sha256').update(script).digest('hex') === reviewedClient, 'unreviewed public pagination client')
      }
      const rows = [...first.cards]
      let next = first.next
      let pages = 1
      while (next !== null) {
        need(next === pages && pages < 15, 'unrecognized or excessive continuation')
        // These are the parameters published by the job listing's Load more control.
        const body = new URLSearchParams({ action: 'loadmore', paged: String(next), listings_per_page: String(first.pageSize) }).toString()
        advertisedRequests.add(body)
        const html = safeText(await reader.fetchText(ajaxUrl, {
          method: 'POST', body, headers: {
            Accept: 'text/html, */*; q=0.01', 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'X-Requested-With': 'XMLHttpRequest', Origin: new URL(home).origin, Referer: applyPage,
          },
        }), ajaxUrl)
        const page = readMarquisContinuation(html, next, first.pageSize)
        rows.push(...page.cards)
        next = page.next
        pages++
      }
      for (const key of ['id', 'url']) need(new Set(rows.map(row => row[key])).size === rows.length, 'duplicate opening ' + key)
      return { rows, pages }
    }
    const opening = await readRoster()
    const observedAt = new Date().toISOString()
    const results = []
    const held = []
    for (const row of opening.rows) {
      allowed.add(row.url)
      try {
        results.push(readMarquisRole(await readHtml(row.url), row, observedAt))
      } catch (error) {
        reader.signal.throwIfAborted()
        if ([401, 403, 429, 451].includes(error.status) || error.accessChallenge) throw error
        held.push({ id: row.id, title: row.title, reason: String(error.message).slice(0, 180) })
      }
    }
    const closing = await readRoster()
    need(equal(opening, closing), 'publisher roster changed during collection')
    const verifiedAt = new Date().toISOString()
    const complete = held.length === 0
    const jobs = results.flatMap(({ job }) => job ? [{ ...job, sourceListingComplete: complete }] : [])
    attachSourceObservationEvidence(jobs, {
      source: provider.source, recordKind: 'vacancy-rows', observedRecordCount: closing.rows.length,
      observedVacancyCount: closing.rows.length, sourceScopeComplete: false,
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: {
      ...jobs.nativeCollectionEvidence, reviewedRoles: results.map(item => item.native), heldRecords: held,
      verifiedIndiaRoles: jobs.length, closingRosterMatched: true, lifecycleCleanupAllowed: false,
    } })
    return attachInventoryEvidence(jobs, {
      status: complete ? (jobs.length ? 'complete-inventory' : 'verified-empty') : 'coverage-gap',
      surface: boardUrl, firstParty: true, listingComplete: complete, lifecycleCleanupAllowed: false, pagesFetched: closing.pages,
      reportedTotal: complete && jobs.length === 0 ? 0 : closing.rows.length,
      indiaFacetCount: complete ? jobs.length : null, verifiedAt,
      reason: complete ? 'paired-first-party-unfiltered-rosters-with-matching-job-worksites' : 'unqualified-role-details:' + held.map(row => row.id).join(','),
    })
  } finally {
    reader.close()
  }
}
