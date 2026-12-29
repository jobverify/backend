import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { disposeResponseBody } from '../../scraper-support/shared/responseBodyDisposal.js'
import { activeHead, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const socialProfile = /^https:\/\/www\.linkedin\.com\/company\/aventior\/?$/i
const recruitingLabel = /\b(?:jobs?|vacancies|openings|open (?:roles|positions)|join (?:our|the) team|apply now|work with us)\b/i

function coverageError(reason) {
  return Object.assign(Error(`Aventior public Careers: ${reason}`), {
    softFailure: true, failureKind: 'source_inventory_unavailable', abortRetries: true,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false,
  })
}

export async function readCurrentAventiorPublisher({ careersUrl, signal, fetchImpl = fetch }) {
  const original = await boundedDeclaredPublicGet(careersUrl, { signal, timeoutMs: 15000,
    overflowError: coverageError('publisher response exceeded its byte limit'),
    fetchImpl: async (url, init) => {
      const response = await fetchImpl(url, { ...init, credentials: 'omit', cache: 'no-store' })
      try {
        await requireNativeHttpResponse(response, url, { context: 'Aventior public Careers', signal: init.signal, callerSignal: signal })
      } catch (error) {
        if (error.status === 202) error.abortRetries = true
        throw error
      }
      if (!/^text\/html\b/i.test(response.headers.get('content-type') ?? '')) {
        await disposeResponseBody(response, { signal: init.signal, bestEffort: true })
        throw coverageError('publisher response content type changed')
      }
      return response
    },
  })
  const body = Buffer.from(original.bodyBase64, 'base64')
  const html = body.toString('utf8')
  const document = readNativeDocument(html)
  const titles = activeHead(html).titles
  const canonical = document.nodes((node) => node.tag === 'link' && node.attrs.rel === 'canonical')
  if (titles.length !== 1 || titles[0] !== 'Careers | Aventior' || canonical.length !== 1
    || canonical[0].attrs.href !== careersUrl || document.nodes((node) => node.tag === 'base').length
    || document.nodes((node) => node.tag === 'h1' && document.text(node) === 'Careers At Aventior').length !== 1) {
    throw coverageError('current publisher identity changed')
  }
  const anchors = document.nodes((node) => node.tag === 'a' && node.attrs.href)
  const socialLabels = anchors.filter((node) => socialProfile.test(node.attrs.href)).map((node) => document.text(node)).sort()
  if (socialLabels.length !== 2 || socialLabels[0] !== '' || socialLabels[1] !== 'Follow Us') {
    throw coverageError('reviewed social declarations changed')
  }
  if (activeRecruitmentNavigationDeclarations(html).length || anchors.some((node) => recruitingLabel.test(document.text(node)))) {
    throw coverageError('a current recruiting declaration needs independent qualification')
  }
  const receipt = { url: original.url, status: original.status, bytes: body.length,
    sha256: createHash('sha256').update(body).digest('hex') }
  signal?.throwIfAborted()
  return { html, receipt, socialLabels }
}
