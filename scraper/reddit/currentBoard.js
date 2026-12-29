import { isDeepStrictEqual } from 'node:util'
import { parse } from 'acorn'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { nativeCountryName, nativeLocationCountryName } from '../../scraper-support/shared/nativeJobPosting.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { buildHttpError, isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { greenhouseCountryLabels, hasUnhandledGreenhouseGeography } from '../../scraper-support/utils/greenhouseLocations.js'
import { isGreenhouseProspectPost } from '../../scraper-support/utils/greenhouseProspects.js'

const careers = 'https://redditinc.com/careers'
const feed = 'https://boards-api.greenhouse.io/v1/boards/reddit/jobs?content=true'
const board = 'https://job-boards.greenhouse.io/reddit'
const countryName = value => nativeCountryName(value === 'The Netherlands' ? 'Netherlands' : value)
const enabled = node => node.tag === 'script' && !Object.hasOwn(node.attrs, 'nomodule')
  && /^(?:|module|(?:text|application)\/javascript)$/i.test(node.attrs.type || '')

export const normalizeRedditWhitespace = value => value == null ? null : String(value).replace(/\u00a0/g, ' ')
  .replace(/[\u2012\u2013\u2014\u2015]/g, '-').replace(/\s+/g, ' ').trim() || null
const gap = reason => Object.assign(new Error(`Reddit current careers: ${reason}`), {
  softFailure: true, failureKind: 'coverage_gap', abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
})

function countryMap(script) {
  let program
  try { program = parse(script, { ecmaVersion: 'latest' }) } catch { throw gap('The published country mapping program is not valid JavaScript') }
  const assignments = program.body.map(node => node.type === 'ExpressionStatement' ? node.expression : null)
    .filter(node => node?.type === 'AssignmentExpression' && node.operator === '=' && node.left.type === 'Identifier'
      && node.left.name === 'countryMapping' && node.right.type === 'ObjectExpression')
  if (assignments.length !== 1) throw gap('The current publisher does not declare one literal country mapping')
  const countries = new Map()
  for (const item of assignments[0].right.properties) {
    if (item.type !== 'Property' || item.computed || item.kind !== 'init' || item.method || item.shorthand
      || typeof item.key?.value !== 'string' || typeof item.value?.value !== 'string' || countries.has(item.key.value)) {
      throw gap('The published worksite country mapping has ambiguous entries')
    }
    countries.set(item.key.value, item.value.value)
  }
  return countries
}

function readPublisher(html) {
  const doc = readNativeDocument(html)
  const canonicals = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical').map(node => node.attrs.href)
  const scripts = doc.nodes(node => enabled(node) && !node.attrs.src && /\bcountryMapping\s*=\s*\{/.test(node.raw ?? ''))
  const filter = doc.nodes(node => enabled(node) && node.attrs.src && Object.hasOwn(node.attrs, 'defer')
    && /^https:\/\/redditinc\.com\/hubfs\/hub_generated\/template_assets\/\d+\/\d+\/\d+\/template_filter\.min\.js$/.test(node.attrs.src))
  if (!isDeepStrictEqual(activeHead(html).titles, ['Careers - Reddit']) || !isDeepStrictEqual(canonicals, [careers])
    || scripts.length !== 1 || filter.length !== 1 || !doc.nodes(node => node.tag === 'a' && doc.text(node) === 'View job openings').length) {
    throw gap('The exact employer careers programme or active worksite filter changed')
  }
  const countries = countryMap(scripts[0].raw)
  const cards = new Map()
  let observedCards = 0
  for (const link of doc.nodes(node => node.tag === 'a' && node.attrs.href?.startsWith(board + '/jobs/'))) {
    const url = link.attrs.href
    const id = Number(url.split('/').at(-1))
    const titles = doc.nodes(node => doc.hasClass(node, 'job-title'), link)
    const scopes = doc.nodes(node => doc.hasClass(node, 'job-location'), link)
    const title = titles.length === 1 && normalizeRedditWhitespace(doc.text(titles[0]))
    const location = scopes.length === 1 && normalizeRedditWhitespace(doc.text(scopes[0]))
    if (!Number.isSafeInteger(id) || id < 1 || url !== `${board}/jobs/${id}` || !title || !location
      || (cards.has(id) && cards.get(id).title !== title)) throw gap('A publisher card has inconsistent role identity or worksite')
    if (!cards.has(id)) cards.set(id, { url, title, places: new Set() })
    cards.get(id).places.add(location)
    observedCards++
  }
  return { cards, countries, client: filter[0].attrs.src, observedCards }
}

function verifyFilter(script) {
  if (!/\bconst countryMap\s*=\s*countryMapping\s*;/.test(script)
    || !/\bjobLocation=\$\("#job-"\+job\.ref\+" \.job-location"\)\.html\(\)/.test(script)
    || !/\bjobsByLocation\[jobLocation\]/.test(script)
    || !/\bfor\s*\(let locName in jobsByLocation\)\s*\{[^{}]*\bmappedCountry=countryMap\[locName\]/.test(script)) {
    throw gap('The declared careers filter no longer uses the published country mapping for role locations')
  }
}

function officeCountry(office, countryNames) {
  const label = office?.location ?? office?.name
  if (typeof label !== 'string' || !label.trim()) return null
  if (office.id === 48028 && office.name === 'Chicago' && office.location === 'Chicago') {
    return countryName(countryNames.get('Chicago, IL'))
  }
  return countryName(countryNames.get(label)) ?? nativeLocationCountryName(label)
}

function qualify(publisher, payload) {
  if (!Array.isArray(payload?.jobs) || payload.meta?.total !== publisher.cards.size || payload.jobs.length !== publisher.cards.size
    || payload.hasMore === true || payload.meta.hasMore === true || payload.meta.nextCursor != null) throw gap('Declared and native role totals disagree')
  const ids = new Set()
  return payload.jobs.map(record => {
    const card = publisher.cards.get(record?.id)
    const locations = typeof record?.location?.name === 'string' ? record.location.name.split(';').map(normalizeRedditWhitespace) : []
    if (!card || ids.has(record.id) || record.company_name !== 'Reddit' || record.absolute_url !== card.url
      || normalizeRedditWhitespace(record.title) !== card.title || !isDeepStrictEqual(card.places, new Set(locations))
      || record.isListed === false || isGreenhouseProspectPost(record)) throw gap('The declared and native job identities or worksite labels disagree')
    ids.add(record.id)
    const countries = [...new Set(locations.map(location => countryName(publisher.countries.get(location))))]
    const offices = Array.isArray(record.offices) ? record.offices.map(office => officeCountry(office, publisher.countries)) : []
    const authoredCountries = greenhouseCountryLabels(record).map(countryName)
    const secondary = [...new Set([...offices, ...authoredCountries])]
    const indiaConflict = countries.includes('India') !== secondary.includes('India')
    const certain = countries.length && !countries.includes(null) && offices.length && !secondary.includes(null)
      && !indiaConflict && !hasUnhandledGreenhouseGeography(record)
    return { id: record.id, locations, countries: certain ? countries.sort() : [], nativeOfficeCountries: secondary.filter(Boolean).sort() }
  })
}

export async function collectRedditBoard({ fetchImpl = globalThis.fetch, signal } = {}) {
  const deadline = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(65000)])
  const htmlType = /^text\/html(?:;|$)/i
  const jsonType = /^application\/json(?:;|$)/i
  let pagesFetched = 0
  async function read(url, type) {
    const response = await boundedDeclaredPublicGet(url, { signal: deadline, timeoutMs: 14000,
      overflowError: gap('The declared public response exceeded its byte budget'),
      fetchImpl: async (request, options) => {
        const reply = await fetchImpl(request, { ...options, credentials: 'omit' })
        if (reply.status !== 200 || isHttpAccessChallenge(reply) || reply.url !== url) {
          void Promise.resolve(reply.body?.cancel?.()).catch(() => {})
          if (reply.status !== 200 || isHttpAccessChallenge(reply)) {
            throw Object.assign(buildHttpError(reply, url), { abortRetries: true, lifecycleCleanupAllowed: false })
          }
          throw gap('A declared public response changed URL')
        }
        return reply
      },
    })
    if (!type.test(response.headers['content-type'] ?? '')) throw gap('A declared public response changed media type')
    const body = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(response.bodyBase64, 'base64'))
    if (type === htmlType && (activeHead(body).titles.some(title => /^(?:just a moment|attention required|access denied|request blocked)/i.test(title))
      || /\b(?:_cf_chl_opt|challenge-form|challenge-running)\b/i.test(body))) {
      throw Object.assign(gap('The registered publisher returned an access interstitial'), {
        failureKind: 'blocked_or_access_denied', accessChallenge: true, httpStatus: 200, upstreamOutage: true,
      })
    }
    pagesFetched++
    return body
  }

  const html = await read(careers, htmlType)
  const opening = readPublisher(html)
  verifyFilter(await read(opening.client, /^(?:application|text)\/(?:x-)?javascript(?:;|$)/i))
  const payload = JSON.parse(await read(feed, jsonType))
  const qualified = qualify(opening, payload)
  const closingFeed = JSON.parse(await read(feed, jsonType))
  const closing = readPublisher(await read(careers, htmlType))
  if (!isDeepStrictEqual(opening, closing) || !isDeepStrictEqual(payload, closingFeed)) throw gap('Publisher or native roster changed during closing')
  return { payload, qualified, pagesFetched, observedCards: opening.observedCards }
}
