import { isDeepStrictEqual } from 'node:util'

import { activeHead, readNativeDocument } from '../../utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../utils/fetch.js'
import { boundedDeclaredPublicGet } from '../boundedDeclaredPublicGet.js'

export const hostedBoardGap = (company, reason) => Object.assign(new Error(`${company} current board: ${reason}`), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

export async function collectCurrentHostedBoard(profile, { fetchImpl = globalThis.fetch, signal } = {}) {
  const { company, careers, embed, board, feed, employerTitle, employerHeading, boardTitle, boardHeading, roleUrl, entry } = profile
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(65000)])
  const gap = reason => hostedBoardGap(company, reason)
  const html = /^text\/html(?:;|$)/i
  const json = /^application\/json(?:;|$)/i
  let pagesFetched = 0

  async function read(url, type, expectedRedirect) {
    const response = await boundedDeclaredPublicGet(url, { signal: deadline, timeoutMs: 12500,
      overflowError: gap('A declared public response exceeded the byte limit'),
      fetchImpl: async (request, options) => {
        const reply = await fetchImpl(request, { ...options, credentials: 'omit' })
        const challenge = isHttpAccessChallenge(reply)
        const redirect = reply.headers?.get?.('location')
        if (expectedRedirect && !challenge && reply.url === url && reply.status === 302 && redirect
          && URL.canParse(redirect, url) && new URL(redirect, url).href === expectedRedirect) {
          void Promise.resolve(reply.body?.cancel?.()).catch(() => {})
          const confirmed = new Response(null, { status: 302, headers: reply.headers })
          Object.defineProperty(confirmed, 'url', { value: url })
          return confirmed
        }
        if (reply.status !== 200 || challenge || reply.url !== url || expectedRedirect) {
          void Promise.resolve(reply.body?.cancel?.()).catch(() => {})
          if (reply.status !== 200 || challenge) {
            throw Object.assign(buildHttpError(reply, url), { abortRetries: true, lifecycleCleanupAllowed: false })
          }
          throw gap('A declared public response changed URL or redirect')
        }
        return reply
      },
    })
    if (expectedRedirect) { pagesFetched++; return null }
    if (!type.test(response.headers['content-type'] ?? '')) throw gap('The declared public response media type changed')
    const body = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64'))
    if (type === html && (activeHead(body).titles.some(title => /^(?:just a moment|attention required|access denied|request blocked)/i.test(title))
      || /\b(?:_cf_chl_opt|challenge-form|challenge-running)\b/i.test(body))) {
      throw Object.assign(gap('A declared public page returned an access interstitial'), {
        failureKind: 'blocked_or_access_denied', httpStatus: 200, accessChallenge: true, upstreamOutage: true,
      })
    }
    pagesFetched++
    return body
  }

  const canonicalUrls = document => document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const normalized = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  function checkPublisher(body) {
    const document = readNativeDocument(body)
    const declarations = document.nodes(node => node.tag === 'script' && node.attrs.src === embed && !Object.hasOwn(node.attrs, 'nomodule')
      && /^(?:|module|(?:text|application)\/javascript)$/i.test(node.attrs.type || ''))
    if (!isDeepStrictEqual(activeHead(body).titles, [employerTitle]) || !isDeepStrictEqual(canonicalUrls(document), [careers]) || declarations.length !== 1
      || document.nodes(node => /^h[1-3]$/.test(node.tag) && document.text(node) === employerHeading).length !== 1) {
      throw gap('The employer or its active Greenhouse board declaration changed')
    }
  }

  async function checkCurrentPublisher() {
    if (entry) {
      const body = await read(entry.url, html)
      const document = readNativeDocument(body)
      const declarations = document.nodes(node => node.tag === 'a' && node.attrs.href && document.text(node) === entry.linkText)
        .filter(node => URL.canParse(node.attrs.href, entry.url) && new URL(node.attrs.href, entry.url).href === entry.declared)
      if (!isDeepStrictEqual(activeHead(body).titles, [entry.title]) || !isDeepStrictEqual(canonicalUrls(document), [entry.url])
        || declarations.length !== 1) throw gap('The employer’s exact openings handoff changed')
      await read(entry.declared, html, careers)
    }
    checkPublisher(await read(careers, html))
  }

  function checkRole(body, card, record) {
    const document = readNativeDocument(body)
    const url = roleUrl(card.id)
    const canonical = canonicalUrls(document)
    const title = document.nodes(node => node.tag === 'h1').map(node => document.text(node))
    const location = document.nodes(node => document.hasClass(node, 'job__location')).map(node => document.text(node))
    if (!isDeepStrictEqual(activeHead(body).titles, [`Job Application for ${card.title} at ${company}`])
      || !isDeepStrictEqual(title, [card.title]) || !isDeepStrictEqual(location, [card.location])
      || canonical.length !== 1 || ![url, url.replace(/^https:/, 'http:')].includes(canonical[0])) {
      throw gap('An exact hosted role did not corroborate its current posted workplace')
    }
    // A role can match the board card while its published worksite wording differs from the feed.
    return !profile.confirmHostedRoleEvidence || profile.confirmHostedRoleEvidence(document, record)
  }

  function readBoard(body) {
    const document = readNativeDocument(body)
    const headings = document.nodes(node => node.tag === 'h1').map(node => document.text(node))
    const totals = document.nodes(node => node.tag === 'h2').map(node => document.text(node)).filter(text => /^\d+ jobs?$/.test(text))
    if (!isDeepStrictEqual(activeHead(body).titles, [boardTitle]) || !isDeepStrictEqual(headings, [boardHeading])
      || totals.length !== 1) throw gap('Native board title or count changed')

    const rows = new Map()
    const links = document.nodes(node => node.tag === 'a' && node.attrs.href && /[?&]gh_jid=|\/jobs\/\d+/.test(node.attrs.href))
    for (const link of links) {
      if (!URL.canParse(link.attrs.href, board)) throw gap('The native role URL is malformed')
      const url = new URL(link.attrs.href, board)
      const id = Number(url.searchParams.get('gh_jid') ?? url.pathname.split('/').at(-1))
      const titles = document.nodes(node => node.tag === 'p' && document.hasClass(node, 'body--medium'), link)
      const locations = document.nodes(node => node.tag === 'p' && document.hasClass(node, 'body--metadata'), link)
      if (!Number.isSafeInteger(id) || id < 1 || url.href !== roleUrl(id) || rows.has(id) || titles.length !== 1 || locations.length !== 1) {
        throw gap('An active board card has an unverified native role or location')
      }
      const tags = document.nodes(node => node.tag === 'span' && document.hasClass(node, 'tag-container'), titles[0])
      const title = document.text(titles[0])
      const badge = tags.length === 1 && document.text(tags[0]) === 'New' && title.endsWith(' New')
      rows.set(id, { id, title: badge ? title.slice(0, -4) : title, location: document.text(locations[0]) })
    }
    if (rows.size !== Number(totals[0].split(' ')[0])) throw gap('The active board did not reconcile with its published count')
    return rows
  }

  await checkCurrentPublisher()
  const client = await read(embed, /^(?:(?:application|text)\/(?:x-)?javascript|text\/html)(?:;|$)/i)
  const boards = [...client.matchAll(/^\s*boardURI:\s*'([^']+)',\s*$/gm)].map(match => match[1])
  if (!isDeepStrictEqual(boards, [board])) throw gap('The declared embed did not identify one exact public job board')

  const opening = readBoard(await read(board, html))
  const payload = JSON.parse(await read(feed, json))
  if (!Array.isArray(payload?.jobs) || payload.meta?.total !== opening.size || payload.jobs.length !== opening.size
    || payload.hasMore === true || payload.meta.hasMore === true || payload.meta.nextCursor != null) {
    throw gap('Rendered and native job totals disagree')
  }
  const seen = new Set()
  const roles = payload.jobs.map(record => {
    const card = opening.get(record?.id)
    if (!card || seen.has(card.id) || record.company_name !== company || !card.title || card.title !== normalized(record.title)
      || card.location !== normalized(record.location?.name) || record.absolute_url !== roleUrl(card.id) || record.isListed === false) {
      throw gap('Rendered and native job identity or location disagree')
    }
    seen.add(card.id)
    return { card, record }
  })
  const corroborated = new Set()
  if (profile.confirmHostedRole) {
    const required = roles.filter(({ record }) => profile.confirmHostedRole(record)).sort((left, right) => left.card.id - right.card.id)
    for (const { card, record } of required) {
      if (checkRole(await read(roleUrl(card.id), html), card, record)) corroborated.add(card.id)
    }
  }
  const closing = readBoard(await read(board, html))
  const closingFeed = JSON.parse(await read(feed, json))
  await checkCurrentPublisher()
  if (!isDeepStrictEqual(opening, closing) || !isDeepStrictEqual(payload, closingFeed)) throw gap('The configured roster changed during collection')
  return { roles, payload, corroborated, pagesFetched, signal: deadline }
}
