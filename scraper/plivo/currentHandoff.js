import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { createDeclaredJobFeedScraper } from '../../scraper-support/native-sources/declaredJobFeeds/nativeCareers.js'
import { selectReviewedAstroAsset } from '../../scraper-support/native-sources/declaredJobFeeds/reviewedAstroAssets.js'
import { activeHead } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'

const accessStatuses = new Set([401, 403, 406, 407, 429, 451])

export function createCurrentPlivoScraper(profile, declaredFeed, defaults = {}) {
  const native = createDeclaredJobFeedScraper(profile, defaults)
  return { name: profile.source, async run(passed = {}) {
    const options = { ...defaults, ...passed }
    if (options.fetchPage || options.fetchJson || options.fetchText) return native.run(passed)

    const { fetchImpl = globalThis.fetch, signal } = options
    const publisher = profile.primaryURL
    const receipts = []
    const hold = (error, failureKind = 'coverage_gap') => Object.assign(error, {
      failureKind: error.failureKind || failureKind, softFailure: true, abortRetries: true,
      sourceScopeComplete: false, lifecycleCleanupAllowed: false,
      nativeCollectionEvidence: { source: profile.source, publisher, declaredFeed, receipts: [...receipts],
        companyGlobalTotal: null, companyIndiaTotal: null, sourceScopeComplete: false, lifecycleCleanupAllowed: false },
    })

    async function read(url, type) {
      const packet = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 12500,
        overflowError: hold(Error('Plivo public response exceeds its input limit')),
        fetchImpl: async (request, init) => {
          const reply = await fetchImpl(request, { ...init, credentials: 'omit' })
          const challenge = isHttpAccessChallenge(reply)
          if (reply.status !== 200 || challenge || reply.url !== url) {
            const blocked = challenge || accessStatuses.has(reply.status)
            receipts.push({ url, status: reply.status, finalUrl: reply.url, type: reply.headers.get('content-type') })
            const error = reply.status !== 200 || challenge ? buildHttpError(reply, url) : Error('Plivo public response changed URL')
            void Promise.resolve(reply.body?.cancel?.()).catch(() => {})
            throw hold(error, blocked ? 'blocked_or_access_denied' : reply.status === 404 ? 'upstream_unavailable' : 'coverage_gap')
          }
          return reply
        },
      })
      const bytes = Buffer.from(packet.bodyBase64, 'base64')
      const digest = createHash('sha256').update(bytes).digest('hex')
      const mediaType = packet.headers['content-type'] ?? ''
      receipts.push({ url, status: packet.status, finalUrl: packet.url, type: mediaType, bytes: bytes.length, sha256: digest })
      if (!type.test(mediaType)) throw hold(Error('Plivo public response media type changed'))
      return { text: bytes.toString('utf8'), digest }
    }

    const careers = await read(publisher, /^text\/html(?:;|$)/i)
    const asset = selectReviewedAstroAsset(careers.text, profile)
    if (!activeHead(careers.text).titles.includes('Jobs | Plivo') || !asset) throw hold(Error('Plivo Careers declaration changed'))
    const component = await read(asset.scriptURL, /^(?:application|text)\/(?:x-)?javascript(?:;|$)/i)
    if (component.digest !== asset.scriptSHA256 || !component.text.includes(declaredFeed)) {
      throw hold(Error('Plivo’s active Jobs component could not be verified'))
    }
    const feed = await read(declaredFeed, /^application\/json(?:;|$)/i)
    try {
      if (!Array.isArray(JSON.parse(feed.text))) throw TypeError('Job list expected')
    } catch {
      throw hold(Error('Plivo’s declared public feed did not return a vacancy list'))
    }
    return native.run(options)
  } }
}
