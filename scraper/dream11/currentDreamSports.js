import { createHash } from 'node:crypto'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, activeIframeSources, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { DREAM11_CATALOG } from './catalog.js'

const { companyName, homepageUrl, parentCompanyName, parentCareersLandingUrl, parentCareersClientUrl, nativeCareersUrl, publicSiteUrl } = DREAM11_CATALOG
const siteRoot = new URL('/', parentCareersLandingUrl).href
const publicJson = new Set([nativeCareersUrl, publicSiteUrl])
const blockedStatuses = new Set([401, 403, 429, 451])
const challengeTitle = /<title[^>]*>\s*(?:Just a moment|Access denied|Attention required|Verify you are human)/i
const accessRedirect = /\/(?:authwall|checkpoint|login|signin|sso)(?:[/?#]|$)/i
const jobLink = /(?:^|\/)(?:careers?|jobs?|openings|vacanc(?:ies|y)|apply|recruitment)(?:[/?#_.-]|$)|jobs\.lever\.co|greenhouse\.io|ashbyhq\.com|darwinbox|myworkdayjobs/i
const jobLabel = /\b(?:current openings|job openings|open positions|open roles|job search|search jobs|view careers|apply now|recruitment)\b|^(?:careers?|jobs?|openings|vacancies|apply|join (?:us|our team))$/i
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const hasOnlyKeys = (value, keys) => isRecord(value) && Object.keys(value).every(key => keys.includes(key))
const resolvesTo = (href, destination) => typeof href === 'string' && URL.canParse(href, siteRoot)
  && new URL(href, siteRoot).href === destination

export async function readDream11PublicPage(url, { fetchImpl = globalThis.fetch, signal } = {}) {
  const accept = publicJson.has(url) ? 'application/json' : url === parentCareersClientUrl ? 'application/javascript,text/javascript,*/*;q=0.8'
    : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
  const response = await boundedDeclaredPublicGet(url, {
    signal,
    overflowError: Error('Dream11 public response exceeds its body budget'),
    fetchImpl: (destination, init) => fetchImpl(destination, { ...init, credentials: 'omit', cache: 'no-store', headers: {
      ...init.headers, Accept: accept,
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
    } }),
  })
  const bytes = Buffer.from(response.bodyBase64, 'base64')
  return { status: response.status, url: response.url, headers: response.headers, bytes, html: bytes.toString('utf8') }
}

export function requireDream11PublicAccess(page, url) {
  if (blockedStatuses.has(Number(page?.status)) || page?.headers?.['cf-mitigated']?.toLowerCase() === 'challenge'
    || page?.headers?.['x-amzn-waf-action']?.toLowerCase() === 'challenge' || challengeTitle.test(page?.html ?? '')
    || accessRedirect.test(page?.headers?.location ?? '')) {
    throw Object.assign(new Error(`Dream11 public access boundary for ${url} (HTTP ${page.status})`), {
      status: page.status, failureKind: 'blocked_or_access_denied', softFailure: true, upstreamOutage: true, abortRetries: true,
    })
  }
  return page
}

export function identifiesCurrentDreamSportsShell(page) {
  if (page.status !== 200 || page.url !== parentCareersLandingUrl || !/^text\/html\b/i.test(page.headers?.['content-type'] ?? '')
    || activeIframeSources(page.html).length !== 0) return false
  const document = readNativeDocument(page.html)
  const head = activeHead(page.html)
  const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  const mounts = document.nodes(node => node.tag === 'div' && node.attrs.id === 'root')
  const declaredClients = document.nodes(node => node.tag === 'script' && resolvesTo(node.attrs.src, parentCareersClientUrl))
  return head.titles.length === 1 && head.titles[0] === parentCompanyName
    && head.metas.some(meta => meta.property === 'og:site_name' && meta.content === parentCompanyName)
    && canonicals.length === 1 && canonicals[0].attrs.href === siteRoot
    && mounts.length === 1 && document.text(mounts[0]) === '' && document.nodes(() => true, mounts[0]).length === 1
    && declaredClients.length === 1 && document.nodes(node => node.tag === 'base').length === 0
    && document.nodes(node => node.tag === 'a' && (jobLink.test(node.attrs.href ?? '') || jobLabel.test(document.text(node)))).length === 0
}

function verifyDreamSportsClient(page) {
  const bytes = page.bytes ?? Buffer.from(page.html ?? '')
  // This reviewed build maps the public route to its culture component and both GETs to the current first-party API.
  if (page.status !== 200 || page.url !== parentCareersClientUrl || !/^(?:text|application)\/javascript\b/i.test(page.headers?.['content-type'] ?? '')
    || bytes.length !== 1421008 || createHash('sha256').update(bytes).digest('hex') !== '20bf32e6abb88380d8cd8ff8a24bfab7fad02ec9cfde4afaa9cef144c8615efc') {
    throw new Error('Dream11 verified public Dream Sports site client changed')
  }
}

function readPublicJson(page, url) {
  if (page.status !== 200 || page.url !== url || !/^application\/json\b/i.test(page.headers?.['content-type'] ?? '')) {
    throw new Error(`Dream11 verified Dream Sports public content response changed: ${url}`)
  }
  try {
    return JSON.parse(page.html)
  } catch (error) {
    throw new Error(`Dream11 verified Dream Sports public JSON changed: ${url}`, { cause: error })
  }
}

export function identifiesDream11PublicSite(site) {
  if (!isRecord(site) || site.preview !== null || !isRecord(site.footer)
    || !/^Sporta Technologies Private Limited\.\s/i.test(site.footer.address ?? '')
    || !/\bMumbai Maharashtra\b/i.test(site.footer.address ?? '')) return false

  const brandedMenus = [site.header_brand_links, site.footer_brand_links]
  const companyMenus = [site.header_links, site.footer_company_links]
  const menus = [...brandedMenus, ...companyMenus, site.social_links]
  if (!menus.every(rows => Array.isArray(rows) && rows.every(row => isRecord(row) && typeof row.label === 'string' && typeof row.url === 'string'))) return false
  const links = [...menus.flat(), { label: site.footer.cta_label, url: site.footer.cta_url }]
  return brandedMenus.every(menu => menu.filter(row => row.label === companyName).length === 1
      && menu.some(row => row.label === companyName && resolvesTo(row.url, homepageUrl)))
    && companyMenus.every(menu => menu.some(row => row.label === 'Life at Dream Sports' && resolvesTo(row.url, parentCareersLandingUrl)))
    && !links.some(row => jobLink.test(row.url ?? '') || jobLabel.test(row.label ?? ''))
}

const cultureObjectKeys = {
  careers_hero: ['heading', 'background_image'],
  careers_intro: ['heading'],
  careers_benefits: ['heading', 'subtext', 'motto'],
  careers_culture: ['title'],
  careers_testimonials: ['heading', 'subtext'],
  careers_seo: ['title', 'description'],
}
const cultureListKeys = {
  benefits: ['created_at', 'heading', 'id', 'image', 'order', 'subtext', 'updated_at'],
  culture_moments: ['created_at', 'id', 'iframe', 'image', 'order', 'placeholder', 'type', 'video'],
  testimonials: ['content', 'created_at', 'designation', 'id', 'image', 'name', 'order', 'updated_at'],
}

export function identifiesDreamSportsCultureContent(content) {
  return hasOnlyKeys(content, [...Object.keys(cultureObjectKeys), ...Object.keys(cultureListKeys)])
    && Object.entries(cultureObjectKeys).every(([key, fields]) => hasOnlyKeys(content[key], fields))
    && Object.entries(cultureListKeys).every(([key, fields]) => Array.isArray(content[key]) && content[key].every(row => hasOnlyKeys(row, fields)))
    && content.careers_hero.heading === 'Game On. Build Big.' && content.careers_testimonials.heading === 'Hear from our Sportans'
    && content.careers_seo.title === 'Life at Dream Sports | Careers'
}

export async function readCurrentDreamSportsEvidence(readPage, now) {
  verifyDreamSportsClient(await readPage(parentCareersClientUrl))
  const site = readPublicJson(await readPage(publicSiteUrl), publicSiteUrl)
  if (!identifiesDream11PublicSite(site)) throw new Error('Dream11 verified Dream Sports site brand or recruitment declaration changed')
  const content = readPublicJson(await readPage(nativeCareersUrl), nativeCareersUrl)
  if (!identifiesDreamSportsCultureContent(content)) throw new Error('Dream11 verified Dream Sports culture content or vacancy declaration changed')

  const jobs = []
  Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
    source: DREAM11_CATALOG.source, publisherVerified: true, dream11BrandVerified: true,
    corporatePublisher: 'Sporta Technologies Private Limited', corporateLocation: 'Mumbai, Maharashtra, India',
    testimonials: content.testimonials.length,
    dream11StaffTestimonials: content.testimonials.filter(row => typeof row.designation === 'string' && /,\s*Dream11$/i.test(row.designation)).length,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, companyIndiaTotal: null, companyGlobalTotal: null,
  } })
  return attachInventoryEvidence(jobs, { status: 'coverage-gap', firstParty: true, listingComplete: false, lifecycleCleanupAllowed: false,
    surface: parentCareersLandingUrl, pagesFetched: 4, verifiedAt: now(),
    reason: 'dream-sports-current-culture-publication-without-vacancy-inventory;dream11-india-and-company-scope-unknown' })
}
