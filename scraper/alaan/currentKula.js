import { isDeepStrictEqual } from 'node:util'
import { nativeCountryName, nativeDate, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { extractKulaNativeJobs, resolveKulaJobDescriptions } from '../../scraper-support/utils/kulaFlight.js'
import { mapWithConcurrency } from '../../scraper-support/utils/mapWithConcurrency.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const COMPANY = 'Alaan'
const ACCOUNT = 1574
export const ALAAN_CAREERS = 'https://www.alaan.com/careers'
export const ALAAN_KULA_BOARD = 'https://careers.kula.ai/alaan'
const employerSites = new Set(['https://alaan.com', 'https://www.alaan.com'])
const kulaOrigin = new URL(ALAAN_KULA_BOARD).origin
const rolePath = /^\/alaan\/([1-9]\d*)(?:-[a-z0-9-]+)?$/
const widgetAPI = 'https://api.kula.ai/v1/job-boards/job-posts'
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

function need(condition, detail) {
  if (!condition) throw new Error('Alaan public Kula: ' + detail)
}

function onEmployerSite(value) {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return employerSites.has(url.origin) && url.pathname === '/' && !url.username && !url.password && !url.search && !url.hash
}

function canonicalLinks(document) {
  return document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
}

export function declaresAlaanKulaWidget(html) {
  const document = readNativeDocument(html, { sourceRanges: true })
  return isDeepStrictEqual(canonicalLinks(document), [ALAAN_CAREERS])
    && isDeepStrictEqual(activeHead(html).titles, ['Join Our Team: Explore Careers at Alaan'])
    && document.nodes(node => node.tag === 'h2' && document.text(node) === 'Open positions').length === 1
    && document.nodes(node => node.tag === 'div' && node.attrs.id === 'kula-jobs').length === 1
    && document.nodes(node => node.tag === 'script' && node.sourceNamespace === 'html' && !node.inert
      && !node.nativeTagUnqualified && !node.attrs.src && !Object.hasOwn(node.attrs, 'nomodule')
      && ['', 'text/javascript', 'application/javascript'].includes(node.attrs.type ?? '')
      && node.raw?.includes(widgetAPI) && node.raw?.includes('fetch(API,')
      && node.raw?.includes('job_board_url') && node.raw?.includes('kula-list')).length === 1
}

function isKulaDocument(url) {
  return url.origin === kulaOrigin && !url.username && !url.password && !url.search && !url.hash
}

function sameRoleURL(value, id) {
  const url = new URL(value, ALAAN_KULA_BOARD)
  need(isKulaDocument(url) && rolePath.exec(url.pathname)?.[1] === String(id), 'public role redirect changed account or posting ID')
  return url.href
}

export function isAlaanKulaURL(value) {
  if (value === ALAAN_KULA_BOARD) return true
  const url = new URL(value)
  return isKulaDocument(url) && rolePath.test(url.pathname)
}

const schemas = document => document.nodes(node => node.tag === 'script'
  && node.attrs.type === 'application/ld+json' && node.raw?.trim()).map(node => JSON.parse(node.raw))

function readBoard(html) {
  const document = readNativeDocument(html, { sourceRanges: true })
  need(isDeepStrictEqual(canonicalLinks(document), [ALAAN_KULA_BOARD])
    && isDeepStrictEqual(activeHead(html).titles, ['Alaan Careers | Open Jobs']), 'the public board identity changed')
  const publishers = schemas(document).filter(model => model?.['@type'] === 'Organization')
  need(publishers.length === 1 && publishers[0].name === COMPANY && onEmployerSite(publishers[0].url)
    && onEmployerSite(publishers[0].sameAs), 'the board no longer identifies the first-party employer')

  const root = document.nodes(node => node.tag === 'root')[0]
  const page = root.children.find(node => node.tag === 'html')
  const body = page?.children.find(node => node.tag === 'body')
  const directScripts = new Set(body?.children.filter(node => node.tag === 'script') ?? [])
  const carriers = document.nodes(node => node.tag === 'script' && node.raw?.trimStart().startsWith('self.__next_f.push('))
  need(carriers.length > 0 && carriers.every(node => directScripts.has(node) && node.sourceNamespace === 'html'
    && !node.inert && !node.nativeTagUnqualified && Object.keys(node.attrs).length === 0
    && html.slice(node.sourceStart, node.sourceOpenEnd) === '<script>'
    && html.slice(node.sourceCloseStart, node.sourceEnd) === '</script>'), 'the active board data carrier changed')
  const flight = carriers.map(node => html.slice(node.sourceStart, node.sourceEnd)).join('')
  const jobs = resolveKulaJobDescriptions(flight, extractKulaNativeJobs(flight, { accountName: 'alaan' }))
  need(jobs.length > 0 && jobs.length <= 100, 'the public board returned an empty or oversized roster')
  need(jobs.every(job => job.account_id === ACCOUNT && Number.isSafeInteger(job.id) && job.id > 0
    && clean(job.title) && job.listed === true && job.is_confidential === false && job.on_career_page === true
    && ['external', 'internal_and_external'].includes(job.kind)), 'the public account, identity or publication status changed')
  return jobs.sort((a, b) => a.id - b.id)
}

function offices(job) {
  const placement = job.ats_job?.offices
  if (!Array.isArray(placement) || !placement.length) return null
  const result = placement.map(office => {
    const country = nativeCountryName(office.country_code)
    const label = clean(office.location)
    if (!country || country !== nativeCountryName(office.country) || country !== nativeLocationCountryName(label)
      || !clean(office.city) || !clean(office.state)) return null
    return { country, label, city: clean(office.city), state: clean(office.state), raw: office }
  })
  return result.every(Boolean) ? result : null
}

function readRole(html, row, url, sites, now) {
  const document = readVisibleNativeDocument(html, { strict: true })
  const postings = schemas(readNativeDocument(html)).filter(model => model?.['@type'] === 'JobPosting')
  const posting = postings[0]
  const title = clean(row.title)
  const start = nativeDate(row.launch_at)
  const end = nativeDate(row.end_at)
  need(postings.length === 1 && isDeepStrictEqual(canonicalLinks(document), [url])
    && clean(posting.title) === title && posting.identifier?.value === String(row.id)
    && posting.identifier.name === COMPANY && posting.hiringOrganization?.name === COMPANY
    && onEmployerSite(posting.hiringOrganization.sameAs)
    && document.nodes(node => node.tag === 'h1' && clean(document.text(node)) === title).length === 1,
  'native role page identity does not match the public listing')
  need(nativeDate(posting.datePosted).iso === start.iso && nativeDate(posting.validThrough).iso === end.iso
    && (!start.iso || Date.parse(start.iso) <= Date.parse(now))
    && (!end.iso || Date.parse(end.iso) > Date.parse(now)), 'native role publication dates or availability disagree')
  const addresses = Array.isArray(posting.jobLocation) ? posting.jobLocation : [posting.jobLocation]
  const key = (country, city, state) => JSON.stringify([country, clean(city), clean(state)])
  const publicSites = addresses.map(entry => key(nativeCountryName(entry?.address?.addressCountry),
    entry?.address?.addressLocality, entry?.address?.addressRegion)).sort()
  const nativeSites = sites.map(site => key(site.country, site.city, site.state)).sort()
  need(isDeepStrictEqual(publicSites, nativeSites), 'native role worksites disagree with the public listing')
  const description = extractActiveDescription(posting.description)
  need(description?.length >= 200 && posting.description === row.ats_job.job_description
    && document.nodes(node => node.tag === 'div' && document.hasClass(node, 'css-91q6on')
      && document.text(node) === description).length === 1, 'native role details are incomplete or changed')
  need(posting.directApply === true, 'the posting no longer advertises a role-specific application')

  const india = sites.filter(site => site.country === 'India')
  const location = [...new Set(india.map(site => site.label))]
  const workplace = { office: 'On-site', hybrid: 'Hybrid', remote: 'Remote' }[row.ats_job.workplace] ?? null
  return {
    source: 'alaan', company: COMPANY, jobId: String(row.id), requisitionId: null, title, country: 'India',
    location: location.join('; '), locations: location,
    city: india.length === 1 ? india[0].city : null, state: india.length === 1 ? india[0].state : null,
    department: clean(row.ats_job.ats_department?.name) || null,
    employmentType: clean(row.ats_job.work_type_name) || null, remoteStatus: workplace,
    postingDate: start.raw, closingDate: end.raw, scrapedAt: now,
    jobDescription: description, sourceDescription: description, sourceNativeDescriptionHTML: posting.description,
    sourceUrl: url, applyUrl: url, link: url, applicationUrlIsGeneric: false,
    companyCareerPage: ALAAN_CAREERS, atsPlatform: 'kula', sourceNativeAccountId: ACCOUNT,
    sourceNativeOffices: sites.map(site => site.raw), sourceDetailComplete: true,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  }
}

export async function collectAlaanKula({ read, check, now, maxJobs }) {
  const opening = readBoard((await read(ALAAN_KULA_BOARD)).html)
  const attempts = await mapWithConcurrency(opening, 2, async row => {
    check()
    const sites = offices(row)
    if (!sites) return { id: row.id, title: row.title, reason: 'The assigned worksite country is unqualified.' }
    if (!sites.some(site => site.country === 'India')) return {}
    try {
      const shortUrl = ALAAN_KULA_BOARD + '/' + row.id
      const entry = await read(shortUrl)
      const target = entry.redirect ? sameRoleURL(entry.redirect, row.id) : shortUrl
      need(!entry.redirect || target !== shortUrl, 'the public role redirected to itself')
      const detail = entry.redirect ? await read(target) : entry
      need(!detail.redirect, 'an additional public role redirect requires verification')
      return { job: readRole(detail.html, row, target, sites, now) }
    } catch (error) {
      check()
      if (error.terminalNativeAccess) return { id: row.id, title: row.title, reason: 'The public role host denied access.' }
      return { id: row.id, title: row.title, reason: error?.message ?? 'The public role could not be verified.' }
    }
  })
  const closing = readBoard((await read(ALAAN_KULA_BOARD)).html)
  need(declaresAlaanKulaWidget((await read(ALAAN_CAREERS)).html), 'the official Kula widget changed during collection')
  check()
  need(isDeepStrictEqual(opening, closing), 'the public roster changed during collection')
  const verified = attempts.flatMap(item => item.job ? [item.job] : [])
  const held = attempts.filter(item => item.reason)
  const jobs = verified.slice(0, maxJobs ?? Infinity)
  const complete = held.length === 0 && jobs.length === verified.length
  for (const job of jobs) job.sourceListingComplete = complete
  return { jobs, observed: opening.length, qualified: verified.length, held, complete }
}
