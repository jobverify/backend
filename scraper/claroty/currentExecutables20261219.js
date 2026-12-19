import {createHash} from 'node:crypto'
import {decodeHTML} from 'entities'
import {readNativeDocument, readNativeAttributeTokens} from '../../scraper-support/utils/activeNativeHtml.js'
import profile from './currentExecutables20261219.json' with {type:'json'}

// These data blocks do not execute as JavaScript. New/unrecognized declaration
// types remain held rather than borrowing a tracker-host or programme wildcard.
const inertTypes = new Set(['application/json', 'application/ld+json', 'text/plain', 'comeet-social', 'comeet-applyform'])
const sha = value => createHash('sha256').update(value).digest('hex')
const alpine = name => name.startsWith('x-') || name.startsWith('@') || name.startsWith(':')
const embedded = new Set(['iframe', 'frame', 'frameset', 'object', 'embed', 'applet'])
const urlAttributes = new Set(['href', 'src', 'action', 'formaction', 'data', 'xlink:href'])
const executionURL = value => /^(?:javascript:|vbscript:|data:(?:text\/html|image\/svg\+xml|application\/xhtml\+xml))/i.test(decodeHTML(value).replace(/[\u0000-\u0020\u007f]/g, ''))

export function collectCurrentClarotyCarriers(html, documentURL) {
  const document = readNativeDocument(html, {sourceRanges: true}), carriers = []
  const uid = /^https:\/\/claroty\.com\/open-positions\/([A-Z\d]+\.[A-Z\d]+)$/i.exec(documentURL)?.[1]
  const tokens = node => {
    if (node.tag === 'root') return []
    const open = html.slice(node.sourceStart, node.sourceOpenEnd), name = /^<([^\s/>]+)/.exec(open)?.[1]
    if (!name) throw Error('Unqualified original source carrier token')
    return readNativeAttributeTokens(open.slice(name.length + 1, -1)).map(([key, value]) => {
      // This sole parameter is already checked against the requested native UID
      // by rolePage(). Preserve the complete literal initializer and quoting.
      if (key === 'x-data' && uid) for (const quote of ["'", '"']) {
        if (value === `comeetPosition(${quote}${uid}${quote})`) value = `comeetPosition(${quote}<CURRENT_ROLE_UID>${quote})`
      }
      return [key, value]
    })
  }
  function visit(node, ancestry) {
    if (typeof node === 'string') return
    const attributes = tokens(node), context = {tag: node.tag, attributes}
    // Bind foreign parsing/integration scopes in whole. The lightweight native
    // tree must never turn SVG/MathML template spellings into HTML inertness.
    if (node.tag === 'svg' || node.tag === 'math') {
      const end = node.sourceEnd ?? (html.slice(node.sourceStart, node.sourceOpenEnd).endsWith('/>') ? node.sourceOpenEnd : null)
      if (end === null) throw Error('Unclosed foreign source carrier scope')
      carriers.push({kind:'foreign-scope', ancestry, context, sha256:sha(html.slice(node.sourceStart, end))}); return
    }
    const type = (node.attrs.type ?? '').toLowerCase()
    const isScript = node.tag === 'script' && !inertTypes.has(type)
    const directives = attributes.some(([name]) => alpine(name))
    const nativeHandlers = attributes.some(([name]) => /^on[a-z]/.test(name))
    const navigation = attributes.some(([name, value]) => urlAttributes.has(name) && executionURL(value))
    const refresh = node.tag === 'meta' && attributes.some(([name, value]) => name === 'http-equiv' && decodeHTML(value).trim().toLowerCase() === 'refresh')
    const embeddedDocument = embedded.has(node.tag) || attributes.some(([name]) => name === 'srcdoc')
    // Bind the complete observed metadata/base context, not only a particular
    // restrictive CSP spelling. Browser-active policy declarations may alter
    // the authority of otherwise unchanged programmes, including when hidden.
    const documentPolicy = node.tag === 'meta' || node.tag === 'base'
    const shadow = node.tag === 'template' && attributes.some(([name]) => name.startsWith('shadowroot'))
    if (isScript || directives || nativeHandlers || navigation || refresh || embeddedDocument || documentPolicy || shadow) {
      carriers.push({kind:isScript?'script':embeddedDocument?'embedded-document':documentPolicy?'document-policy':shadow?'declarative-shadow':'native-or-declarative', ancestry, context,
        ...((isScript || embeddedDocument) ? {bytes:Buffer.byteLength(node.raw ?? ''), sha256:sha(node.raw ?? '')} : {})})
    }
    // The template element's own Alpine directives execute, and x-if/x-for
    // instantiate their contents. Plain HTML template contents remain inert.
    if (node.tag === 'template' && !shadow && !attributes.some(([name]) => name === 'x-for' || name === 'x-if')) return
    node.children.forEach(child => visit(child, [...ancestry, context]))
  }
  visit(document.nodes(node => node.tag === 'root')[0], [])
  return carriers
}

export function qualifyCurrentClarotyExecutables(html, documentURL) {
  let url
  try { url = new URL(documentURL) } catch { return false }
  if (url.origin !== 'https://claroty.com' || url.username || url.password || url.search || url.hash) return false
  const surface = url.pathname === '/careers' ? 'careers' : url.pathname === '/open-positions' ? 'listing'
    : /^\/open-positions\/[A-Z\d]+\.[A-Z\d]+$/i.test(url.pathname) ? 'role' : null
  if (!surface) return false
  try {
    const declarations = sha(JSON.stringify(collectCurrentClarotyCarriers(html, documentURL)))
    return profile.bySurface[surface].includes(declarations)
  } catch { return false }
}
