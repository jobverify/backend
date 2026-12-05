import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

import { FLATWORLD_MORTGAGE_PROCESSING_CATALOG as PROVIDER_METADATA } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const SOURCE = PROVIDER_METADATA.source
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasVerifiedApplicationFormSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)

  return normalized.includes('Please fill in the form below')
    && normalized.includes('Select profile applying for')
    && normalized.includes('Mortgage Processor')
    && normalized.includes('Mortgage Underwriters')
    && normalized.includes('Flatworld Mortgage Pvt. Ltd.')
}

export const hasPublicJobListingsSignal = (html = '') =>
  /\b(current openings|job openings|view openings|open positions)\b/i.test(String(html ?? ''))
    && !/Please fill in the form below/i.test(String(html ?? ''))

const currentTitle = 'Flatworld Solutions: Career Contact Form'
const requireCurrent = (ok, reason) => {
  if (!ok) throw new Error('Flatworld current application-form contract: ' + reason)
}
const hasNativeJobPosting = value => value && typeof value === 'object' && (
  value['@type'] === 'JobPosting' || Array.isArray(value['@type']) && value['@type'].includes('JobPosting')
  || Object.values(value).some(child => Array.isArray(child) ? child.some(hasNativeJobPosting) : hasNativeJobPosting(child))
)
const describeIntake = html => {
  const doc = readNativeDocument(html), head = activeHead(html)
  requireCurrent(!doc.nodes(node => (node.attrs.itemtype || '').split(/\s+/)
    .some(value => /^https?:\/\/schema\.org\/JobPosting\/?$/.test(value))).length, 'new native vacancy publication requires review')
  for (const script of doc.nodes(node => node.tag === 'script' && (node.attrs.type || '').toLowerCase() === 'application/ld+json')) {
    let model
    try { model = JSON.parse(script.raw) } catch { requireCurrent(false, 'native structured publication changed') }
    requireCurrent(!hasNativeJobPosting(model), 'new native vacancy publication requires review')
  }
  const forms = doc.nodes(node => node.tag === 'form')
  const current = String(html).includes(currentTitle) || forms.some(node => node.attrs.id === 'careerform')
  let form = null, profileChoices = [], applicantCountryChoices = []
  if (current) {
    requireCurrent(head.titles.length === 1 && head.titles[0] === currentTitle
      && doc.nodes(node => node.tag === 'head').length === 1, 'active publisher title changed')
    requireCurrent(doc.nodes(node => node.tag === 'h1').length === 1
      && doc.text(doc.nodes(node => node.tag === 'h1')[0]) === 'Do you think you can s-t-r-e-t-c-h your limits?', 'active invitation changed')
    requireCurrent(!doc.nodes(node => node.tag === 'base' || node.tag === 'meta' && /refresh/i.test(node.attrs['http-equiv'] || '')).length, 'publisher navigation needs review')
    const canonicals = doc.nodes(node => node.tag === 'link' && (node.attrs.rel || '').split(/\s+/)
      .some(value => value.toLowerCase() === 'canonical'))
    requireCurrent(canonicals.length === 0 || canonicals.length === 1 && canonicals[0].attrs.href === CAREERS_URL,
      'active publisher canonical changed')
    form = forms[0]
    requireCurrent(forms.length === 1 && form.attrs.id === 'careerform' && form.attrs.name === 'careerform'
      && form.attrs.method.toLowerCase() === 'post' && form.attrs.enctype === 'multipart/form-data'
      && form.attrs.action === '/careers/forms/apply-submit.php', 'candidate form declaration changed')
    const choices = name => {
      const fields = doc.nodes(node => node.tag === 'select' && node.attrs.name === name, form)
      requireCurrent(fields.length === 1, 'candidate preference field changed: ' + name)
      return doc.nodes(node => node.tag === 'option', fields[0]).map(node => ({
        label: doc.text(node), declaredValue: node.attrs.value ?? null,
      }))
    }
    profileChoices = choices('Profile')
    applicantCountryChoices = choices('Country')
    requireCurrent(profileChoices.some(row => row.label === 'Mortgage Processor')
      && profileChoices.some(row => row.label === 'Mortgage Underwriters')
      && applicantCountryChoices.some(row => row.label === 'India'), 'candidate choices changed')
  }
  return {
    source: SOURCE, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0,
    currentNativePublicationVerified: current, sourceScopeComplete: false, sourceListingComplete: false,
    companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
    externalFormProgrammeQualified: false, applicationURLRead: true, formActionURLRead: false,
    applicationInteractions: 0, applicationSubmissions: 0,
    sourceNativeRaw: [{ sourceUrl: CAREERS_URL, sourceNativeHtml: html, recordKind: 'candidate-intake',
      country: null, city: null, jobId: null, legalHiringEmployer: null, fullRoleCriteria: null,
      profileChoices, applicantCountryChoices, declaredFormAction: form?.attrs.action ?? null,
      choicesEstablishVacancies: false, applicantChoicesEstablishJobCountries: false }],
  }
}
const unavailable = nativeCollectionEvidence => Object.assign(new Error(
  'Flatworld Mortgage Processing inventory unavailable: a candidate intake form does not establish vacancies or an empty inventory',
), {
  code: 'FLATWORLD_NATIVE_INVENTORY_UNAVAILABLE', source: SOURCE, failureKind: 'source_inventory_unavailable',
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

export const createFlatworldMortgageProcessingScraper = () => ({
  async run(options = {}) {
    const signal = options.signal
    try {
      signal?.throwIfAborted()
      const { fetchText = defaultFetchText } = options
      const careersHtml = await fetchText(CAREERS_URL, { signal })
      signal?.throwIfAborted()
      const evidence = describeIntake(careersHtml)
      if (!hasVerifiedApplicationFormSignal(careersHtml)) {
        throw new Error('Flatworld Mortgage Processing verified careers form no longer matches the known public surface')
      }
      if (hasPublicJobListingsSignal(careersHtml)) {
        throw new Error('Flatworld Mortgage Processing now exposes a public job listings surface')
      }
      throw unavailable(evidence)
    } finally { signal?.throwIfAborted() }
  },
})

export const run = async (options = {}) => createFlatworldMortgageProcessingScraper().run(options)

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
