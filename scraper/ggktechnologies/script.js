import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildHttpError } from '../../scraper-support/utils/fetch.js'

import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

import { GGK_TECHNOLOGIES_CATALOG as PROVIDER_METADATA } from './catalog.js'
import { readCurrentGgkPublisher } from './currentPublisher.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export { PROVIDER_METADATA }
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const REDIRECT_TARGET_URL = PROVIDER_METADATA.redirectTargetUrl
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

const normalizeWhitespace = (value) => String(value ?? '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\u00a0/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

export const hasRedirectedHomepageSignal = (html = '') => {
  const normalized = normalizeWhitespace(html)

  return normalized.includes('Your Trusted IT Solutions and Digital Transformation Company')
    && normalized.includes('Innova Solutions')
}

export const pageExposesGgkJobListings = (html = '') => {
  const publicHtml = String(html ?? '')
    .replace(/<input\b(?=[^>]*\btype\s*=\s*["']hidden["'])[^>]*>/gi, '')
  return /ggk/i.test(publicHtml) && /careers|jobs|software engineer|developer/i.test(publicHtml)
}

export const createGGKTechnologiesScraper = () => ({
  async run(options = {}) {
    const signal = options.signal
    try {
      signal?.throwIfAborted()
      const { fetchText, fetchImpl } = options
      const page = fetchText ? await fetchText(HOMEPAGE_URL, { signal })
        : await readCurrentGgkPublisher({ homepageUrl: HOMEPAGE_URL, redirectTargetUrl: REDIRECT_TARGET_URL, signal, fetchImpl })
      signal?.throwIfAborted()
      const status = typeof page === 'object' && page !== null ? page.status : null
      if (Number.isInteger(status) && status !== 200) throw buildHttpError({ status, url: null }, HOMEPAGE_URL)
      const html = typeof page === 'string' ? page : page?.html
      if (typeof html !== 'string' || !hasRedirectedHomepageSignal(html)) {
        throw new Error('The GGK Technologies first-party domain no longer matches the verified redirect target contract')
      }
      if (pageExposesGgkJobListings(html)) {
        throw new Error('The GGK Technologies first-party domain now exposes GGK-branded public job listings')
      }
      const doc = readNativeDocument(html)
      const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
      if (page?.publicReceipts && (canonicals.length !== 1 || canonicals[0].attrs.href !== REDIRECT_TARGET_URL)) {
        throw new Error('GGK Technologies redirected publisher canonical address changed')
      }
      const nativeCollectionEvidence = {
        source: SOURCE, recordKind: 'unqualified-redirected-publisher', configuredEmployerQualified: false,
        currentNativePublicationVerified: false, sourceScopeComplete: false, sourceListingComplete: false,
        companyIndiaTotal: null, companyGlobalTotal: null, lifecycleCleanupAllowed: false,
        applicationURLRead: false, applicationSubmissions: 0,
        ...(page?.publicReceipts ? { publicReceipts: page.publicReceipts, redirectedPublisherVerified: true } : {}),
        sourceNativeRaw: [{ requestedUrl: HOMEPAGE_URL, sourceNativeHtml: html, country: null, jobId: null,
          legalHiringEmployer: null, fullRoleCriteria: null, observedPublisherName: 'Innova Solutions',
          recruitingDeclarations: doc.nodes(node => node.tag === 'a' && /careers?|jobs?|vacanc|openings?/i.test(doc.text(node)))
            .map(node => ({ label: doc.text(node), declaredTarget: node.attrs.href ?? null })) }],
      }
      throw Object.assign(new Error('GGK Technologies inventory unavailable: the redirected Innova publisher does not establish configured GGK vacancies or an empty inventory'), {
        code: 'GGK_NATIVE_INVENTORY_UNAVAILABLE', source: SOURCE, failureKind: 'source_inventory_unavailable',
        softFailure: true, upstreamOutage: false, abortRetries: true, sourceScopeComplete: false, sourceListingComplete: false,
        lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null, nativeCollectionEvidence,
      })
    } finally { signal?.throwIfAborted() }
  },
})

export const run = async (options = {}) => createGGKTechnologiesScraper().run(options)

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
