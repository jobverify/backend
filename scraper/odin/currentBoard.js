import { boundedDeclaredPublicRead } from '../../scraper-support/native-sources/boundedDeclaredPublicRead.js'
import { roleURL, text } from '../../scraper-support/native-sources/declaredJobFeeds/nativeData.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { readLiteralFlightRecords } from '../../scraper-support/utils/kulaFlight.js'
import { readVisibleNativeDocument } from '../../scraper-support/utils/visibleNativeHtml.js'

const notionOrigin = 'https://joinodin.notion.site'
const notionReadUrl = notionOrigin + '/api/v3/loadCachedPageChunkV2'
const pageIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const boardSectionTypes = new Set(['sub_header', 'sub_sub_header', 'divider'])

function requireOdin(condition, message) {
  if (!condition) throw new Error('Odin careers: ' + message)
}

function * careersFlightLinks(value) {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value) && value[0] === '$' && /^(?:a|\$L[0-9a-f]+)$/.test(value[1])) {
    const props = value[3]
    if (text(props?.children).toLowerCase() === 'careers' && typeof props.href === 'string') yield props.href
  }
  for (const child of Object.values(value)) yield * careersFlightLinks(child)
}

function hasCareersLink(html, profile, expectedUrl) {
  const doc = readVisibleNativeDocument(html, { strict: true })
  const links = doc.nodes(node => node.tag === 'a' && node.attrs.href && text(doc.text(node)).toLowerCase() === 'careers')
    .map(node => node.attrs.href)
  // Odin's Next.js footer is rendered in a deferred segment. Read the link
  // from the literal element records that also supply its browser rendering.
  const flight = readLiteralFlightRecords(html, { allowEmptyAsyncStreams: true })
  for (const record of flight?.values() ?? []) {
    if (record.kind === 'model') links.push(...careersFlightLinks(record.value))
  }
  return links.length > 0 && links.every(link => URL.canParse(link, profile.primaryURL)
    && new URL(link, profile.primaryURL).href === expectedUrl)
}

const titleFragments = block => block.properties?.title ?? []
const blockTitle = block => text(titleFragments(block).map(fragment => fragment[0]).join(''))
const shortPageUrl = id => notionOrigin + '/' + id.replaceAll('-', '')

async function readPage(id, { signal, fetchImpl = globalThis.fetch, fetchPage, onPageRead }) {
  const body = JSON.stringify({ page: { id }, cursor: { stack: [] }, verticalColumns: false })
  onPageRead?.()
  const page = await boundedDeclaredPublicRead(notionReadUrl, {
    signal,
    request: { method: 'POST', body },
    overflowError: new Error('Odin careers: public Notion response exceeds the read limit'),
    fetchImpl: async (url, init) => {
      const headers = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Origin: notionOrigin,
        Referer: shortPageUrl(id),
      }
      let response
      if (fetchPage) {
        const receipt = await fetchPage(url, { ...init, headers })
        const bytes = Buffer.from(receipt.bodyBase64, 'base64')
        response = new Response(bytes.length ? bytes : null, { status: receipt.status, headers: receipt.headers })
        Object.defineProperty(response, 'url', { value: receipt.url })
      } else {
        response = await fetchImpl(url, { ...init, headers })
      }
      await requireNativeHttpResponse(response, url, {
        context: 'Odin public Notion page', signal: init.signal, callerSignal: signal,
      })
      return response
    },
  })
  requireOdin(/^application\/json\b/i.test(page.headers['content-type'] ?? ''), 'public Notion response is not JSON')
  const data = JSON.parse(Buffer.from(page.bodyBase64, 'base64').toString('utf8'))
  const findBlock = blockId => data.recordMap?.block?.[blockId]?.value?.value
  const root = findBlock(id)
  requireOdin(pageIdPattern.test(data.spaceId) && root?.id === id && root.type === 'page' && root.alive === true
    && root.space_id === data.spaceId, 'public Notion page identity changed')
  requireOdin(Array.isArray(data.cursors) && data.cursors.length === 0 && Array.isArray(root.content)
    && new Set(root.content).size === root.content.length, 'public Notion page is incomplete')
  const blocks = root.content.map(blockId => {
    const block = findBlock(blockId)
    requireOdin(pageIdPattern.test(blockId) && block?.id === blockId && block.alive === true && block.parent_id === id
      && block.space_id === data.spaceId, 'public Notion page has an incomplete block')
    return block
  })
  return { root, blocks }
}

function rolePages(blocks) {
  const heading = blocks.findIndex(block => block.type === 'header' && blockTitle(block).toLowerCase() === 'open roles')
  requireOdin(heading >= 0, 'the public Open Roles section is missing')
  const nextHeading = blocks.findIndex((block, index) => index > heading && block.type === 'header')
  const section = blocks.slice(heading + 1, nextHeading === -1 ? undefined : nextHeading)
  const roles = []
  for (const block of section) {
    if (block.type === 'page' && blockTitle(block)) roles.push(block)
    else requireOdin(boardSectionTypes.has(block.type) || block.type === 'text' && !blockTitle(block) && !block.content?.length,
      'the public Open Roles section has an unsupported entry')
  }
  return roles
}

export async function readOdinPublisherRoles(html, options) {
  const { profile } = options
  const boardUrl = profile.primaryPages[1]
  requireOdin(hasCareersLink(html, profile, boardUrl), 'the company Careers link changed')
  const board = new URL(boardUrl)
  requireOdin(board.origin === notionOrigin, 'the company Careers link has an unexpected Notion site')
  const compactId = board.pathname.match(/[0-9a-f]{32}$/)?.[0]
  requireOdin(compactId, 'the company Careers link lacks a Notion page ID')
  const boardId = compactId.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
  const { root, blocks } = await readPage(boardId, options)
  requireOdin(blockTitle(root) === 'Careers at Odin', 'the public Notion board title changed')

  const links = Object.create(null)
  for (const page of rolePages(blocks)) {
    const role = await readPage(page.id, options)
    requireOdin(role.root.parent_id === boardId && role.root.space_id === root.space_id
      && blockTitle(role.root) === blockTitle(page), 'a public Notion role does not match the board')
    const targets = new Set(role.blocks.filter(block => /\bapply here\b/i.test(blockTitle(block)))
      .flatMap(block => titleFragments(block).flatMap(fragment => (fragment[1] ?? [])
        .filter(annotation => annotation[0] === 'a').map(annotation => annotation[1]))))
    for (const applyUrl of targets) {
      const id = URL.canParse(applyUrl) ? new URL(applyUrl).pathname.split('/')[2] : undefined
      if (!pageIdPattern.test(id ?? '') || !roleURL(profile, applyUrl, id, true)) continue
      requireOdin(targets.size === 1 && !Object.hasOwn(links, id), 'ambiguous Notion application link')
      links[id] = { title: blockTitle(page), applyUrl, pageUrl: shortPageUrl(page.id) }
    }
  }
  return links
}
