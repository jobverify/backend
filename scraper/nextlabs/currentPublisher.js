import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'

export const source = 'nextlabs'
export const careers = 'https://www.nextlabs.com/team/career/'
const origin = new URL(careers).origin

const unavailable = (message, evidence) => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...evidence,
})

export function isCurrentRoleUrl(value) {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.href === value && url.origin === origin && !url.username && !url.password && !url.search && !url.hash
    && /^\/job-description\/[a-z\d-]+\/$/i.test(url.pathname)
}

function activeDocument(html) {
  const doc = readNativeDocument(html)
  const { titles, metas } = activeHead(html)
  if (titles.some(title => /^(?:access denied|request blocked|attention required|checking your browser|just a moment|forbidden|sign in|log in|verify (?:that )?you are human)/i.test(title))
    || doc.nodes(node => node.tag === 'form' && /^(?:challenge-form|cf-challenge-form)$/i.test(node.attrs.id ?? '')).length) {
    throw unavailable('the native publisher returned an access interstitial', {
      httpStatus: 200, upstreamOutage: true, accessChallenge: true, failureKind: 'blocked_or_access_denied',
    })
  }
  return { doc, titles, metas }
}

const canonicals = doc => doc.nodes(node => node.tag === 'link' && (node.attrs.rel ?? '').split(/\s+/).includes('canonical'))

function roleIdentityMatches(doc, metas, url) {
  const canonical = canonicals(doc)
  const publicUrls = metas.filter(meta => meta.property === 'og:url')
  if (publicUrls.some(meta => meta.content !== url)) return false
  if (canonical.length) return canonical.length === 1 && canonical[0].attrs.href === url
  const publishers = metas.filter(meta => meta.property === 'og:site_name')
  return publicUrls.length === 1 && publishers.length === 1 && publishers[0].content === 'NextLabs'
}

export function readCurrentRoster(html) {
  const { doc, titles } = activeDocument(html)
  const canonical = canonicals(doc)
  const headings = doc.nodes(node => /^h[1-4]$/.test(node.tag)).map(node => doc.text(node))
  if (titles.length !== 1 || titles[0] !== 'Career - NextLabs' || canonical.length !== 1 || canonical[0].attrs.href !== careers
    || doc.nodes(node => node.tag === 'base').length
    || !headings.includes('Career Openings') || !headings.includes('Join the NextLabs team')) {
    throw unavailable('the configured Careers publisher identity changed')
  }
  const roles = new Map()
  for (const anchor of doc.nodes(node => node.tag === 'a' && node.attrs.href)) {
    if (!URL.canParse(anchor.attrs.href, careers)) continue
    const url = new URL(anchor.attrs.href, careers).href
    if (!/^\/job-description\//i.test(new URL(url).pathname)) continue
    if (!isCurrentRoleUrl(url)) throw unavailable('the configured Careers page declares a role outside its reviewed detail routes')
    const title = doc.text(anchor)
    if (title) roles.set(url, title)
  }
  if (!roles.size) throw unavailable('the configured Careers page has no attributable published role links')
  return roles
}

export function readCurrentWorksite(html, url) {
  const { doc, titles, metas } = activeDocument(html)
  const headings = doc.nodes(node => node.tag === 'h1').map(node => doc.text(node)).filter(Boolean)
  const values = doc.nodes(node => ['p', 'div', 'li', 'dd', 'dt', 'span', 'strong'].includes(node.tag))
    .map(node => doc.text(node)).filter(value => value.length <= 180 && /^(?:Job )?Locations?\s*:\s*\S/i.test(value))
    .map(value => value.replace(/^(?:Job )?Locations?\s*:\s*/i, ''))
  const locations = [...new Set(values)]
  const identity = headings.length === 1 && titles.length === 1 && /^JD:\s*.+\s*-\s*NextLabs$/i.test(titles[0])
    && roleIdentityMatches(doc, metas, url)
  const localApplicationDeclared = doc.nodes(node => node.tag === 'a'
    && /^mailto:[^@?]+@nextlabs\.com(?:\?|$)/i.test(node.attrs.href ?? '')).length > 0
  return { identity, title: headings[0] ?? null, locations, localApplicationDeclared }
}

const authoredPlaces = new Map([
  ['india', 'India'], ['us', 'United States'], ['usa', 'United States'], ['united states', 'United States'],
  ['united states of america', 'United States'], ['california', 'United States'], ['ohio', 'United States'],
  ['malaysia', 'Malaysia'], ['singapore', 'Singapore'], ['europe', 'Europe'], ['emea', 'EMEA'], ['france', 'France'],
])

export function qualifyCurrentWorksite(locations) {
  if (locations.length !== 1) return null
  const location = locations[0]
  const expanded = location.replace(/\bsan mateo,\s*(?:California|CA)\b/gi, 'United States')
  const parts = expanded.split(/\s*(?:[,;/|]|\band\b|\bor\b)\s*/i).filter(Boolean)
  const scopes = parts.map(part => authoredPlaces.get(part.trim().toLowerCase().replace(/\./g, '')))
  if (scopes.length && scopes.every(Boolean)) return [...new Set(scopes)]
  if (/^[\p{L}\p{M} .-]+(?:,\s*[\p{L}\p{M} .-]+)*,\s*India$/iu.test(location)
    && !/\b(?:and|or|except|excluding|not|remote|anywhere)\b/i.test(location)
    && !scopes.some(scope => scope && scope !== 'India')) return ['India']
  return null
}
