import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { MEDIBUDDY_CATALOG as catalog } from './catalog.js'

const accessStatuses = new Set([401, 402, 403, 406, 407, 429, 451])
const layoutCommands = new Set(['as', 'ae', 'te', 'umv'])
const docsOrigin = 'https://docs.google.com'
const text = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const isDoc = url => url.origin === docsOrigin && /^\/document\/d\/[A-Za-z\d_-]+\/edit\/?$/.test(url.pathname)
const isRole = url => url.origin === catalog.trakstarJobsHost && /^\/jobs\/[A-Za-z\d_-]+\/$/.test(url.pathname) && !url.search

const fail = message => Object.assign(new Error('MediBuddy ' + message), {
  failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

export function inactiveTrakstarNotice(html) {
  const doc = readNativeDocument(html)
  const headings = doc.nodes(node => /^h[1-6]$/.test(node.tag) && /^Inactive account\.?$/i.test(doc.text(node)))
  const canonical = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return headings.length === 1 && canonical.length === 1 && canonical[0].attrs.href === 'https://recruiterbox.com/inactive-ats'
    && doc.nodes(node => node.tag === 'root').some(node => /no longer using Trakstar Hire/i.test(doc.text(node)))
}

function readModelObject(source, start) {
  let depth = 0, quoted = false, escaped = false
  for (let index = start; index < source.length; index += 1) {
    const character = source[index]
    if (quoted) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') quoted = false
    } else if (character === '"') quoted = true
    else if (character === '{') depth += 1
    else if (character === '}' && --depth === 0) return JSON.parse(source.slice(start, index + 1))
  }
  throw fail('public document contains an incomplete native model')
}

export function decodePublicMediDocument(html, title) {
  const doc = readNativeDocument(html)
  const titles = doc.nodes(node => node.tag === 'title')
  const documentTitle = titles.length === 1 ? text(titles[0].raw) : null
  const normalized = value => text(value).replace(/[_\u2010-\u2015]/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase()
  const nativeTitle = normalized(documentTitle)
  const targetTitle = normalized(title)
  if (!targetTitle || !/\bGoogle Docs$/i.test(documentTitle ?? '') || !nativeTitle.includes(targetTitle)) {
    return { documentTitle, failureKind: 'identity-mismatch', modelText: null }
  }
  const scripts = doc.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type)
  const chunks = scripts.flatMap(node => {
    const source = node.raw ?? ''
    return [...source.matchAll(/(?:^|[;\n])\s*DOCS_modelChunk\s*=\s*(?=\{"parts":)/g)]
      .map(match => readModelObject(source, match.index + match[0].length))
  })
  const revision = chunks[0]?.revision
  if (!Number.isSafeInteger(revision) || chunks.some(chunk => chunk.revision !== revision || !Array.isArray(chunk.parts)
    || chunk.parts.some(part => !Array.isArray(part?.commands)))) {
    return { documentTitle, failureKind: 'native-document-model-unverified', modelText: null }
  }
  let modelText = ''
  for (const command of chunks.flatMap(chunk => chunk.parts.flatMap(part => part.commands))) {
    if (layoutCommands.has(command?.ty)) continue
    if (command?.ty !== 'is' || command.ibi !== modelText.length + 1 || typeof command.s !== 'string') {
      return { documentTitle, failureKind: 'native-document-model-unverified', modelText: null }
    }
    modelText += command.s
  }
  return modelText ? { documentTitle, revision, modelText } : { documentTitle, failureKind: 'missing-content', modelText: null }
}

export async function readMediPublicPage(url, { signal, fetchImpl }) {
  const endpoint = new URL(url)
  if (!catalog.firstPartyJobPages.includes(url) && !isRole(endpoint) && !isDoc(endpoint)) {
    throw fail('public read is outside the configured publisher and advertised details')
  }
  const packet = await boundedDeclaredPublicGet(url, { signal, timeoutMs: 15000,
    fetchImpl: (target, options) => fetchImpl(target, { ...options, credentials: 'omit',
      headers: { Accept: 'text/html,application/xhtml+xml' } }),
    overflowError: fail('public response exceeded the body limit'),
  })
  const response = { ...packet, headers: new Headers(packet.headers) }
  const html = Buffer.from(packet.bodyBase64, 'base64').toString('utf8')
  const challenge = isHttpAccessChallenge(response)
    || /<title[^>]*>\s*(?:Just a moment|Access denied|Forbidden|Attention required|Request unsuccessful)|\bcf-chl-opt\b/i.test(html)
  const documentGate = isDoc(endpoint) && (/^https:\/\/accounts\.google\.com\//i.test(packet.headers.location ?? '')
    || /<title[^>]*>\s*(?:Request access|You need access|Sign in\s*-\s*Google Accounts)/i.test(html))
  if (challenge || documentGate || accessStatuses.has(packet.status)) {
    throw Object.assign(buildHttpError(response, url), {
      accessChallenge: challenge || documentGate, failureKind: 'blocked_or_access_denied', softFailure: true,
      upstreamOutage: true, abortRetries: true, lifecycleCleanupAllowed: false,
    })
  }
  if (packet.url !== url || !/^text\/html\b/i.test(packet.headers['content-type'] ?? '')) throw fail('public route or content type changed')
  if (packet.status !== 200 && !(packet.status === 404 && isRole(endpoint) && inactiveTrakstarNotice(html))) {
    throw buildHttpError(response, url)
  }
  return { html, status: packet.status }
}
