import { createHash } from 'node:crypto'

import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { ActiveNativeContentError, decodeNativeEntities, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { TRUMINDS_SOFTWARE_SYSTEMS_CATALOG as provider } from './catalog.js'

const { source, companyCareerPage, officialBrandName, handoffBoardUrl } = provider
const publisherTitle = 'Careers at Truminds | Join Our Innovation-Driven Team'
const insertionHash = '7ce736ce948050c22883621e5702b0085a3c1875b6f8302a1fc3257be903eb8f'
const completionHash = '93268a0726ec1efaa676ae5171f84267e72b7c3d215b6190794cb4069d5f58d8'
const boardClient = '/main.dc3801e9cf6e6912f0d5.chunk.js'

const sha = value => createHash('sha256').update(value).digest('hex')
const children = node => node.children.filter(child => typeof child !== 'string')
const retained = node => [node, ...children(node).flatMap(retained)]
const fail = message => firstPartyFailure(source, message, {
  failureKind: 'surface_drift_or_fail_closed', incompleteScope: true, sourceScopeComplete: false,
})
function need(ok, message) {
  if (!ok) throw fail(message)
}
function one(nodes, label) {
  need(nodes.length === 1, `Missing or ambiguous ${label}`)
  return nodes[0]
}

function readDocument(html) {
  try { return readNativeDocument(html, { sourceRanges: true }) }
  catch (error) {
    if (!(error instanceof ActiveNativeContentError)) throw error
    throw fail(error.message)
  }
}

function nativePage(html) {
  const raw = readDocument(html)
  const root = one(raw.nodes(node => node.tag === 'root'), 'publisher document')
  const document = one(raw.nodes(node => node.tag === 'html'), 'publisher html')
  const head = one(raw.nodes(node => node.tag === 'head'), 'publisher head')
  const body = one(raw.nodes(node => node.tag === 'body'), 'publisher body')
  need(children(root).includes(document) && children(document).includes(head) && children(document).includes(body)
    && !retained(root).some(node => node.tag === 'base'), 'The native document boundary or base changed')
  return { raw, root, head, body }
}

export function verifyCurrentTrumindsPublisher(html) {
  const { raw, root, body } = nativePage(html)
  const directMetadata = [
    [node => node.tag === 'title' && node.sourceNamespace === 'html', node => decodeNativeEntities(node.raw) === publisherTitle],
    [node => node.tag === 'link' && node.attrs.rel?.toLowerCase() === 'canonical', node => node.attrs.href === companyCareerPage],
    [node => node.tag === 'meta' && node.attrs.property === 'og:title', node => node.attrs.content === publisherTitle],
  ]
  // The current streamed page appends these document metadata elements directly to the body.
  need(directMetadata.every(([matches, qualify]) => {
    const matching = raw.nodes(matches)
    return matching.length === 1 && children(body).includes(matching[0]) && qualify(matching[0])
  }), 'The current Truminds employer careers metadata changed')

  const nodes = retained(root)
  const byId = id => one(nodes.filter(node => node.attrs.id === id), `Truminds stream marker ${id}`)
  const marker = byId('B:1')
  const shell = byId('S:1')
  const slot = byId('P:2')
  const segment = byId('S:2')
  const scripts = raw.nodes(node => node.tag === 'script' && !node.attrs.src && !node.attrs.type
    && !Object.hasOwn(node.attrs, 'nomodule'))
  const insertion = one(scripts.filter(script => sha(script.raw ?? '') === insertionHash), 'reviewed careers insertion')
  const completion = one(scripts.filter(script => sha(script.raw ?? '') === completionHash), 'reviewed careers completion')
  const bodyChildren = children(body)
  const pending = bodyChildren[bodyChildren.indexOf(marker) + 1]
  const main = one(children(shell).filter(node => node.tag === 'main'), 'reviewed careers main content')
  need(marker.tag === 'template' && bodyChildren.includes(marker) && Object.keys(marker.attrs).length === 1
    && pending?.tag === 'div' && /<!--\$\?-->\s*$/.test(html.slice(0, marker.sourceStart))
    && html.slice(marker.sourceOpenEnd, marker.sourceCloseStart).trim() === ''
    && html.slice(marker.sourceEnd, pending.sourceStart).trim() === ''
    && /^\s*<!--\/\$-->/.test(html.slice(pending.sourceEnd)), 'The public careers loading boundary changed')
  need(shell.tag === 'div' && segment.tag === 'div' && [shell, segment].every(node => node.sourceNamespace === 'html'
    && Object.hasOwn(node.attrs, 'hidden') && Object.keys(node.attrs).length === 2 && bodyChildren.includes(node))
    && slot.tag === 'template' && Object.keys(slot.attrs).length === 1
    && children(main).includes(slot) && html.slice(slot.sourceOpenEnd, slot.sourceCloseStart).trim() === ''
    && bodyChildren.includes(insertion) && bodyChildren.includes(completion)
    && slot.sourceEnd <= insertion.sourceStart && segment.sourceEnd <= insertion.sourceStart
    && insertion.sourceEnd <= completion.sourceStart && shell.sourceEnd <= completion.sourceStart,
  'The published careers segment is not bound to the reviewed insertion and completion')

  const document = readDocument(html.slice(segment.sourceOpenEnd, segment.sourceCloseStart))
  const opening = one(document.nodes(node => node.tag === 'h2' && document.text(node) === 'Job Positions'), 'public openings heading')
  const heading = one(document.nodes(node => node.tag === 'div' && children(node).includes(opening)), 'public openings heading group')
  const group = one(document.nodes(node => node.tag === 'div' && children(node)[0] === heading), 'owned public openings group')
  const list = children(group)[1]
  const cards = list?.tag === 'div' ? children(list) : []
  need(children(group).length === 2 && cards.length === 2 && ['United States', 'India'].every((region, index) => {
    const card = cards[index]
    const labels = document.nodes(node => node.tag === 'span' && document.text(node) === `Opportunities in ${region}`, card)
    const actions = document.nodes(node => node.tag === 'a', card)
    return labels.length === 1 && actions.length === 1
      && document.text(actions[0]) === 'View Job Positions' && actions[0].attrs.href === handoffBoardUrl
  }), 'The active current Truminds country controls no longer declare the verified board')
  return handoffBoardUrl
}

export function verifyCurrentTrumindsBoard(html) {
  const { raw, head, body } = nativePage(html)
  const titles = raw.nodes(node => node.tag === 'title' && node.sourceNamespace === 'html')
  const site = raw.nodes(node => node.tag === 'meta' && node.attrs.property === 'og:site_name')
  const roots = raw.nodes(node => node.attrs.id === 'root')
  need(titles.length === 1 && children(head).includes(titles[0]) && decodeNativeEntities(titles[0].raw) === officialBrandName
    && site.length === 1 && children(head).includes(site[0]) && site[0].attrs.content === officialBrandName
    && roots.length === 1 && roots[0].tag === 'div' && children(body).includes(roots[0])
    && raw.nodes(node => node.tag === 'script' && node.attrs.src === boardClient
      && /^(?:|(?:text|application)\/(?:java|ecma)script)$/i.test(node.attrs.type ?? '')
      && !Object.hasOwn(node.attrs, 'nomodule')).length === 1,
  'The current Truminds TurboHire board employer or reviewed application declaration changed')
}
