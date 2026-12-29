import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { readLiteralModel } from '../../scraper-support/native-sources/literalModel.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { nativeCountryName, nativeDate } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'
import { STRATOGENT_TECHNOLOGY_SERVICES_CATALOG as provider } from './catalog.js'

const source = provider.source
const configuredUrl = provider.companyCareerPage
const declaredUrl = 'https://ptp.cloud/careers/india'
const canonicalUrl = `${declaredUrl}/`
const employerId = 'https://ptp.cloud/#stratogent'

const failure = (message, fields) => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})

function readStructuredPosting(doc) {
  const records = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'application/ld+json').flatMap(node => {
    const { validJSON, value } = readLiteralModel(node.raw)
    if (!validJSON) throw failure('current publisher contains malformed structured data')
    return [value].flat().flatMap(record => [record, ...[record?.['@graph'] ?? []].flat()])
  })
  const postings = records.filter(record => [record?.['@type']].flat().includes('JobPosting'))
  const employers = records.filter(record => record?.['@id'] === employerId)
  const posting = postings[0]
  const address = posting?.jobLocation?.address
  const country = nativeCountryName(address?.addressCountry)
  if (postings.length !== 1 || employers.length !== 1 || employers[0].name !== 'Stratogent, Inc.'
    || posting.hiringOrganization?.['@id'] !== employerId || posting.identifier?.value !== 'india-it-careers'
    || posting.title !== 'IT Careers at Stratogent (PTP India)' || country !== 'India') {
    throw failure('the reviewed publisher posting or named employer changed')
  }

  const posted = nativeDate(posting.datePosted, { required: true })
  const closing = nativeDate(posting.validThrough, { required: true })
  if (posted.iso > closing.iso || closing.iso.slice(0, 10) >= new Date().toISOString().slice(0, 10)) {
    throw failure('the publisher posting no longer proves an expired date')
  }

  return { id: posting.identifier.value, title: posting.title, employer: employers[0].name, country,
    locality: address.addressLocality, datePosted: posted.raw, validThrough: closing.raw, exclusionReason: 'expired-publisher-posting' }
}

export async function runCurrentStratogent({ signal, fetchImpl = globalThis.fetch, hasPublicJobsSignal }) {
  const responses = []
  const responseFor = (url, expectedRedirect, redirectTarget) => boundedDeclaredPublicGet(url, { signal,
    overflowError: failure('public response exceeded the byte limit'),
    fetchImpl: async (input, init) => {
      const response = await fetchImpl(input, { ...init, credentials: 'omit', cache: 'no-store' })
      const receipt = { url, status: response.status, responseUrl: response.url, bodyComplete: false }
      responses.push(receipt)
      if (expectedRedirect && response.status === expectedRedirect && response.url === url && !response.redirected
        && response.headers.get('location') === redirectTarget && !isHttpAccessChallenge(response)) {
        receipt.location = redirectTarget
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        return { url: response.url, status: response.status, headers: response.headers, body: null }
      }

      await requireNativeHttpResponse(response, input, { context: 'Stratogent public Careers route', signal: init.signal, callerSignal: signal })
      if (expectedRedirect || response.redirected || !/^text\/html\b/i.test(response.headers.get('content-type') ?? '')) {
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        throw failure('the exact Careers redirect or canonical HTML identity changed', { status: response.status })
      }
      return response
    },
  })

  try {
    await responseFor(configuredUrl, 302, declaredUrl)
    await responseFor(declaredUrl, 301, canonicalUrl)
    const page = await responseFor(canonicalUrl)
    const bytes = Buffer.from(page.bodyBase64, 'base64')
    const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const titles = activeHead(html).titles
    if (titles.some(title => /^(?:checking your browser|just a moment|forbidden|access denied|verify (?:that )?you are human)\b/i.test(title))) {
      throw failure('the declared Careers page returned an access interstitial', { status: page.status, accessChallenge: true,
        upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
    }
    Object.assign(responses.at(-1), { bodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })

    const doc = readNativeDocument(html)
    const visible = readVisibleNativeDocument(html)
    const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    const intake = visible.nodes(node => node.tag === 'p' && visible.text(node).startsWith('We are always hiring.'))
    const careersEmail = visible.nodes(node => node.tag === 'a' && node.attrs.href === 'mailto:careers-india@stratogent.com')
    if (titles.length !== 1 || titles[0] !== 'PTP India Careers: Grow Fast in Biotech & Life Sciences IT'
      || doc.nodes(node => node.tag === 'base').length || canonicals.length !== 1 || canonicals[0].attrs.href !== canonicalUrl
      || intake.length !== 1 || careersEmail.length !== 1 || hasPublicJobsSignal(html)) {
      throw failure('the canonical Careers identity, intake, or active vacancy scope changed')
    }

    const excludedPosting = readStructuredPosting(doc)
    const jobs = []
    const audit = { source, responses, recordKind: 'mixed', observedRecordCount: 2, observedVacancyCount: 0,
      excludedPosting, generalResumeIntakeDeclared: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      companyIndiaTotal: null, companyGlobalTotal: null }
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: canonicalUrl, firstParty: true, pagesFetched: 1,
      listingComplete: false, lifecycleCleanupAllowed: false, reportedTotal: null, indiaFacetCount: null,
      reason: 'The current Stratogent Careers handoff shows general résumé intake and an expired publisher posting. India and company vacancy totals remain unknown.' })
    signal?.throwIfAborted()
    return jobs
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof Error) {
      error.abortRetries = true
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: { source, responses, sourceScopeComplete: false,
        lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null }, configurable: true })
    }
    throw error
  }
}
