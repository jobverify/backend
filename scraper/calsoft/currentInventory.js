import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const pageSize = 10
const maximumPages = 20
const reviewedProgrammeSha256 = 'f20d68474e8bc2633ca372571dacf531283b03582c0a1e107f24900c215067d7'
const digest = (body) => createHash('sha256').update(body).digest('hex')

function requireCurrent(condition, message) {
  if (!condition) throw Object.assign(Error(`Calsoft current careers: ${message}`), {
    softFailure: true, failureKind: 'parser_or_contract_error', abortRetries: true,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

function declaredProgramme(html, careersUrl) {
  const document = readNativeDocument(html)
  const title = activeHead(html).titles
  const canonical = document.nodes((node) => node.tag === 'link' && node.attrs.rel === 'canonical')
  requireCurrent(title.length === 1 && /^Careers at Calsoft\b/.test(title[0]) && canonical.length === 1
    && canonical[0].attrs.href === careersUrl && !document.nodes((node) => node.tag === 'base').length, 'publisher identity changed')
  const scripts = document.nodes((node) => node.tag === 'script'
    && /^\/_next\/static\/chunks\/app\/career\/page-[0-9a-f]+\.js$/.test(node.attrs.src ?? ''))
  requireCurrent(scripts.length === 1, 'active Careers programme declaration changed')
  return new URL(scripts[0].attrs.src, careersUrl).href
}

function listingPage(text, page) {
  let payload
  try {
    payload = JSON.parse(text)
  } catch {
    requireCurrent(false, 'native listing JSON is invalid')
  }
  requireCurrent(payload?.page === page && payload.limit === pageSize && Number.isSafeInteger(payload.total)
    && payload.total >= 0 && payload.total <= maximumPages * pageSize && Array.isArray(payload.data)
    && payload.count === payload.data.length && payload.count === Math.min(pageSize, Math.max(0, payload.total - (page - 1) * pageSize)),
  'native listing count or page changed')
  const publications = payload.data.map((record) => {
    requireCurrent(typeof record?._id === 'string' && /^[a-f0-9]{24}$/.test(record._id)
      && typeof record.publish === 'boolean', 'native listing publication status is incomplete')
    return [record._id, record.publish]
  })
  return { total: payload.total, publications }
}

export async function runCurrentCalsoftInventory({ careersUrl, signal, fetchImpl = fetch }) {
  const responses = []
  const read = async (url, mime) => {
    const original = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
      overflowError: Error('Calsoft public careers response exceeded the byte limit'),
      fetchImpl: async (requested, init) => {
        const response = await fetchImpl(requested, { ...init, credentials: 'omit', cache: 'no-store' })
        try {
          await requireNativeHttpResponse(response, requested, { context: 'Calsoft public careers', signal: init.signal, callerSignal: signal })
        } catch (error) {
          if (error.status === 202) error.abortRetries = true
          throw error
        }
        return response
      },
    })
    requireCurrent(mime.test(original.headers['content-type'] || ''), 'native response content type changed')
    const body = Buffer.from(original.bodyBase64, 'base64')
    const receipt = { url, status: original.status, bytes: body.length, sha256: digest(body) }
    responses.push(receipt)
    return { text: body.toString('utf8'), receipt }
  }

  const htmlType = /^text\/html\b/i
  const publisher = await read(careersUrl, htmlType)
  const programmeUrl = declaredProgramme(publisher.text, careersUrl)
  const programme = await read(programmeUrl, /^(?:application|text)\/javascript\b/i)
  requireCurrent(programme.receipt.sha256 === reviewedProgrammeSha256, 'the declared public listing programme changed')

  const pageUrl = (number) => new URL(`/api/careers?page=${number}&limit=${pageSize}`, careersUrl).href
  const readPage = async (page) => listingPage((await read(pageUrl(page), /^application\/json\b/i)).text, page)
  const collect = async () => {
    const first = await readPage(1)
    const records = [...first.publications]
    for (let page = 2; records.length < first.total; page += 1) {
      const next = await readPage(page)
      requireCurrent(next.total === first.total, 'native total changed between pages')
      records.push(...next.publications)
    }
    requireCurrent(new Set(records.map(([id]) => id)).size === first.total, 'native listing identity repeated')
    return { total: first.total, published: records.filter(([, isPublished]) => isPublished).length,
      membershipSha256: digest(JSON.stringify(records.sort(([left], [right]) => left.localeCompare(right)))) }
  }
  const opening = await collect()
  const closing = await collect()
  requireCurrent(opening.membershipSha256 === closing.membershipSha256 && opening.total === closing.total
    && opening.published === closing.published, 'native closing publication membership changed')
  const lastPublisher = await read(careersUrl, htmlType)
  requireCurrent(declaredProgramme(lastPublisher.text, careersUrl) === programmeUrl, 'closing Careers programme changed')
  signal?.throwIfAborted()

  const jobs = []
  // The reviewed public client maps the whole returned roster to cards.
  // Publication flags alone cannot establish that this visible roster is empty.
  const empty = opening.total === 0
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: 'calsoft', publisher: careersUrl, selectedInventory: pageUrl(1),
    reportedNativeRecords: opening.total, recordsMarkedPublished: opening.published, matchingPublicationPasses: true,
    publicClientMapsAllNativeRecords: true, responses,
    companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  } })
  return attachInventoryEvidence(jobs, { status: empty ? 'verified-empty' : 'coverage-gap', surface: pageUrl(1), firstParty: true,
    listingComplete: empty, pagesFetched: responses.length - 3, reportedTotal: empty ? 0 : null,
    lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
    reason: empty ? 'The paired current Calsoft listings both reported zero records'
      : 'The Calsoft public client lists native records whose publication and role scope require independent qualification',
  })
}
