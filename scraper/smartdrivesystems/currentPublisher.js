import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import SMART_DRIVE_SYSTEMS_CATALOG from './catalog.js'

const { source, companyCareerPage } = SMART_DRIVE_SYSTEMS_CATALOG
const allJobsUrl = 'https://api.greenhouse.io/v1/boards/smartdrivesystems/jobs'

const failure = (message, fields) => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})

function declaresAllJobs(html) {
  const doc = readNativeDocument(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const anchors = doc.nodes(node => node.tag === 'a' && node.attrs.href === '#all'
    && doc.hasClass(node, 'all') && doc.text(node) === 'VIEW ALL OPEN POSITIONS')
  const mounts = doc.nodes(node => doc.hasClass(node, 'all-jobs'))
  const programs = doc.nodes(node => node.tag === 'script' && !node.attrs.src && node.attrs.type === 'text/javascript'
    && /jQuery\(["']a\.all["']\)\.click\(function\s*\(\s*\)/.test(node.raw)
    && /jQuery\.ajax\(\{\s*type:\s*'GET',\s*url:\s*'https:\/\/api\.greenhouse\.io\/v1\/boards\/smartdrivesystems\/jobs'/.test(node.raw)
    && node.raw.includes("jQuery('.all-jobs')") && node.raw.includes('jQuery.each(orders.jobs,')
    && node.raw.includes('order.absolute_url') && node.raw.includes('order.title') && node.raw.includes('order.location.name'))
  return !doc.nodes(node => node.tag === 'base').length && canonicals.length === 1 && canonicals[0].attrs.href === companyCareerPage
    && anchors.length === 1 && mounts.length === 1 && programs.length === 1
}

export async function readCurrentSmartDrive({ fetchImpl = globalThis.fetch, signal, hasOfficialCareersSignal, pageExposesTrustworthyPublicJobs }) {
  const responses = []
  const read = (url, isBoard = false) => boundedDeclaredPublicGet(url, { signal,
    overflowError: failure('public Careers response exceeded the byte limit'),
    fetchImpl: async (input, init) => {
      const response = await fetchImpl(input, { ...init, credentials: 'omit', cache: 'no-store' })
      const receipt = { url, status: response.status, responseUrl: response.url, bodyComplete: false }
      responses.push(receipt)
      if (isBoard && response.status === 404 && response.url === url && !response.redirected
        && /^application\/json\b/i.test(response.headers.get('content-type') ?? '') && !isHttpAccessChallenge(response)) {
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        return { url: response.url, status: response.status, headers: response.headers, body: null }
      }

      await requireNativeHttpResponse(response, input, { context: 'SmartDrive public Careers route', signal: init.signal, callerSignal: signal })
      if (isBoard || response.redirected || !/^text\/html\b/i.test(response.headers.get('content-type') ?? '')) {
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        throw failure('the reviewed publisher or All Jobs response contract changed', { status: response.status })
      }
      return response
    },
  })

  try {
    const page = await read(companyCareerPage)
    const bytes = Buffer.from(page.bodyBase64, 'base64')
    const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const titles = activeHead(html).titles
    if (titles.some(title => /^(?:checking your browser|just a moment|forbidden|access denied|verify (?:that )?you are human)\b/i.test(title))) {
      throw failure('the configured Careers page returned an access interstitial', { status: page.status, accessChallenge: true,
        upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
    }
    Object.assign(responses[0], { bodyComplete: true, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
    if (titles.length !== 1 || titles[0] !== 'SmartDrive - A company that is a leader in its market.'
      || !hasOfficialCareersSignal(html) || pageExposesTrustworthyPublicJobs(html) || !declaresAllJobs(html)) {
      throw failure('the current Careers page or its All Jobs declaration changed')
    }

    await read(allJobsUrl, true)
    const jobs = []
    const audit = { source, responses, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0,
      declaredAllJobsUrl: allJobsUrl, sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null }
    attachSourceObservationEvidence(jobs, audit)
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: audit, configurable: true })
    attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: companyCareerPage, firstParty: true, pagesFetched: 1,
      listingComplete: false, lifecycleCleanupAllowed: false, reportedTotal: null, indiaFacetCount: null,
      reason: 'SmartDrive declares a Greenhouse All Jobs route that returned HTTP 404. India and company vacancy totals remain unknown.' })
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
