import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

import { CLOUD4C_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = CLOUD4C_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const APPLICATION_FORM_URL = PROVIDER_METADATA.applicationFormUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value = '') => String(value)
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim()

export const hasOfficialCareersSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)
  return normalized.includes('Cloud4C Makes a Difference. For the Industry and its Brightest Talents')
    && normalized.includes('Discover your new career that makes you happy')
    && /href="https:\/\/careers\.cloud4c\.com\/go\/All-Jobs\/517580\/"/i.test(String(html))
    && normalized.includes("Couldn't find the right opportunity? Write to us")
}

export const isGenericApplicationForm = (html = '') => {
  const normalized = normalizeWhitespace(html)
  return normalized.includes('Application form')
    && normalized.includes('Job Title*')
    && normalized.includes('Job Location*')
    && normalized.includes('Name*')
    && normalized.includes('Experience*')
}

const currentTitle = 'Cloud4C Careers - Creating Transformation Stories Together'
const currentHeading = 'Join Cloud4C, part of Capgemini'
const requireCurrent = (ok, reason) => { if (!ok) throw new Error('Cloud4C current publisher contract: ' + reason) }
const hasNativeJobPosting = value => value && typeof value === 'object' && (
  value['@type'] === 'JobPosting' || Array.isArray(value['@type']) && value['@type'].includes('JobPosting')
  || Object.values(value).some(child => Array.isArray(child) ? child.some(hasNativeJobPosting) : hasNativeJobPosting(child))
)
const currentPublisher = html => {
  const doc = readNativeDocument(html, { sourceRanges: true }), head = activeHead(html)
  const headings = doc.nodes(node => node.tag === 'h1')
  if (!head.titles.includes(currentTitle) && !headings.some(node => doc.text(node) === currentHeading)) return null
  const heads = doc.nodes(node => node.tag === 'head')
  requireCurrent(heads.length === 1 && head.titles.length === 1 && head.titles[0] === currentTitle
    && doc.nodes(node => node.tag === 'title', heads[0]).length === 1, 'publisher title or active head changed')
  requireCurrent(headings.length === 1 && doc.text(headings[0]) === currentHeading, 'publisher heading changed')
  requireCurrent(!doc.nodes(node => node.tag === 'base' || node.tag === 'meta' && /refresh/i.test(node.attrs['http-equiv'] || '')).length, 'publisher navigation needs review')
  for (const [property, value] of [['og:site_name', 'Cloud4C'], ['og:url', CAREERS_URL], ['og:title', currentTitle]]) {
    const metas = doc.nodes(node => node.tag === 'meta' && node.attrs.property === property)
    requireCurrent(metas.length === 1 && metas[0].attrs.content === value && doc.nodes(node => node === metas[0], heads[0]).length === 1, 'publisher metadata changed')
  }
  const canonicals = doc.nodes(node => node.tag === 'link' && (node.attrs.rel || '').split(/\s+/).some(token => token.toLowerCase() === 'canonical'))
  requireCurrent(canonicals.length === 0 || canonicals.length === 1 && canonicals[0].attrs.href === CAREERS_URL, 'publisher canonical changed')
  const contacts = doc.nodes(node => node.attrs.id === 'contact')
  const forms = doc.nodes(node => node.tag === 'form')
  requireCurrent(contacts.length === 1 && forms.length === 1 && forms[0].attrs.id === 'mktoForm_2054'
    && !forms[0].attrs.action
    && doc.nodes(node => ['input', 'select', 'textarea'].includes(node.tag), forms[0]).length === 0, 'native contact-form placeholder changed')
  const contactSections = doc.nodes(node => node.tag === 'section'
    && doc.nodes(child => child === contacts[0], node).length === 1 && doc.nodes(child => child === forms[0], node).length === 1)
  requireCurrent(contactSections.length === 1 && doc.nodes(node => node.tag === 'h2'
    && doc.text(node) === "Couldn't find the right opportunity? Write to us, and we will get back to you if anything comes up", contacts[0]).length === 1, 'native contact invitation and form section changed')
  const anchors = doc.nodes(node => node.tag === 'a')
  const invitations = anchors.filter(node => ['Apply Here', 'Apply Now'].includes(doc.text(node)))
  requireCurrent(invitations.length === 2 && new Set(invitations.map(node => doc.text(node))).size === 2
    && invitations.every(node => node.attrs.href === '#contact' && !Object.keys(node.attrs).some(key => key.startsWith('on'))
      && !Object.hasOwn(node.attrs, 'disabled') && node.attrs['aria-disabled'] !== 'true'), 'native hiring invitation changed')
  for (const node of anchors) {
    const label = doc.text(node), href = node.attrs.href || ''
    if (/\b(?:careers?|jobs?|vacancies|openings?|apply (?:now|here))\b/i.test(label)
      || /greenhouse|lever\.co|myworkdayjobs|careers\.cloud4c|\/(?:jobs|careers)(?:[/?#]|$)/i.test(href)) {
      requireCurrent(invitations.includes(node) || label === 'Careers' && ['/careers', CAREERS_URL].includes(href), 'new native recruiting declaration requires review')
    }
  }
  for (const script of doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json')) {
    let model
    try { model = JSON.parse(script.raw) } catch { requireCurrent(false, 'native structured publication changed') }
    requireCurrent(!hasNativeJobPosting(model), 'new native role publication requires review')
  }
  return { source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0,
    sourceScopeComplete: false, companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
    currentNativePublicationVerified: true, externalFormProgrammeQualified: false,
    applicationURLRead: false, applicationInteractions: 0,
    sourceNativeRaw: [{ sourceUrl: CAREERS_URL, sourceNativeHtml: html, country: null, jobId: null,
      legalHiringEmployer: null, fullRoleCriteria: null, formPlaceholderId: forms[0].attrs.id,
      invitations: invitations.map(node => ({ label: doc.text(node), declaredTarget: node.attrs.href,
        sourceNativeHtml: html.slice(node.sourceStart, node.sourceEnd) })) }] }
}

const unavailable = (reason, nativeCollectionEvidence) => Object.assign(new Error('Cloud4C inventory unavailable: ' + reason), {
  code: 'CLOUD4C_NATIVE_INVENTORY_UNAVAILABLE', source: SOURCE, failureKind: 'source_inventory_unavailable',
  softFailure: true, upstreamOutage: false, abortRetries: true, sourceListingComplete: false,
  sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null,
  nativeCollectionEvidence,
})

const defaultFetchText = (url, { signal } = {}) => fetchTextWithRetry(url, {
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
  label: SOURCE, signal,
  timeoutMs: 15000,
})

export const createCloud4CScraper = () => ({
  async run(options = {}) {
    const signal = options.signal
    try {
      signal?.throwIfAborted()
      const { fetchText = defaultFetchText } = options
      const read = async url => {
        signal?.throwIfAborted()
        try { return await fetchText(url, { signal }) }
        finally { signal?.throwIfAborted() }
      }
      const careersHtml = await read(CAREERS_URL)
      const current = currentPublisher(careersHtml)
      if (current) throw unavailable('Current employer page declares contact-form hiring invitations; role identity, country, criteria and inventory remain unqualified', current)
      if (!hasOfficialCareersSignal(careersHtml)) {
        throw new Error('Cloud4C verified careers page no longer matches the trusted first-party contract')
      }
      const applicationFormHtml = await read(APPLICATION_FORM_URL)
      if (!isGenericApplicationForm(applicationFormHtml)) {
        throw new Error('Cloud4C application form no longer matches the verified generic no-openings contract')
      }
      throw unavailable('A generic application form does not establish employer vacancies or an empty inventory', {
        source: SOURCE, currentNativePublicationVerified: false, sourceScopeComplete: false,
        companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
        sourceNativeRaw: [{ sourceUrl: CAREERS_URL, sourceNativeHtml: careersHtml }, { sourceUrl: APPLICATION_FORM_URL, sourceNativeHtml: applicationFormHtml }],
      })
    } finally { signal?.throwIfAborted() }
  },
})

export const run = async (options = {}) => createCloud4CScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
