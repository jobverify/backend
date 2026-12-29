import { createCurrentReader, need } from './currentRead20261117.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'

const HOME = 'https://absolutdata.com/'
export async function runCurrentAbsolutdata(options = {}) {
  const io = createCurrentReader(options, [[HOME, 'html']], { maxReads: 1 })
  try {
    await io.read(HOME)
    need(false, 'reachable root requires current publisher/recruitment authority review; inventory remains unknown')
  } catch (error) {
    options.signal?.throwIfAborted()
    const code = error?.cause?.code ?? error?.code
    const tlsMismatch = code === 'ERR_TLS_CERT_ALTNAME_INVALID'
    if (!tlsMismatch && code !== 'UND_ERR_CONNECT_TIMEOUT') throw error
    throw firstPartyFailure('absolutdata', tlsMismatch ? 'Original root TLS hostname validation failed' : 'Exact registered root connection timed out', {
      cause: error, code, transportCode: code, requestedUrl: HOME, abortRetries: tlsMismatch,
      upstreamOutage: true, failureKind: 'network_or_timeout', sourceScopeComplete: false,
      sourceAudit: {
        source: 'absolutdata', transportFailure: { requestedUrl: HOME, code }, publicRequestReceipts: io.stats().receipts,
        sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null,
      },
    })
  } finally {
    io.close()
  }
}
