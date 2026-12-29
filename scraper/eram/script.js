import { fileURLToPath } from 'node:url'

import { boundedDeclaredPublicGet } from '../../scraper-support/native-sources/boundedDeclaredPublicGet.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const HOMEPAGE_URL = 'https://eramholdings.com/'
export const CAREER_PAGE_URL = 'https://eramholdings.com/career.php'
export const CURRENT_HOMEPAGE_URL = 'https://www.eramholdings.com/'
export const CURRENT_CAREER_PAGE_URL = 'https://www.eramholdings.com/careers'

const CURRENT_HOME_TITLE = 'ERAM Holdings | Diversified Group, Saudi Arabia, GCC & India'
const CURRENT_CAREERS_TITLE = 'Careers | ERAM Holdings'
const EMPTY_OPENINGS_TEXT = [
  'Open roles Job openings Current vacancies across ERAM Holdings and our operating companies.',
  'No posts available Please visit this section later.',
  'In the meantime, you can send your CV and we will keep you in mind for roles that match. Send your CV',
].join(' ')

export const validateCareerHomepage = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Eram Holdings\s*<\/title>/i.test(page)
    && /href=["']career\.php["'][^>]*>\s*Careers\s*<\/a>/i.test(page)
    && /Al Khobar,\s*Saudi Arabia/i.test(page)
}

export const validateNoOpeningsPage = (html) => {
  const page = String(html ?? '')

  return /<title>\s*Eram Holdings\s*<\/title>/i.test(page)
    && /href=["']career\.php["'][^>]*>\s*Careers\s*<\/a>/i.test(page)
    && /Reason To Join Eram Holdings/i.test(page)
    && /We Work Together/i.test(page)
    && /Guaranteed career progress/i.test(page)
    && /ajax_contact\(event\)/i.test(page)
    && /php_functionCarrier\.php/i.test(page)
    && /captcha/i.test(page)
}

const matchesPublisher = (html, doc, title, canonical) => {
  const { titles } = activeHead(html)
  const links = doc.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
  return titles.length === 1 && titles[0] === title
    && links.length === 1 && links[0].attrs.href === canonical
}

const validateCurrentHomepage = html => {
  const doc = readNativeDocument(html)
  return matchesPublisher(html, doc, CURRENT_HOME_TITLE, CURRENT_HOMEPAGE_URL.slice(0, -1))
    && doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Careers'
      && (node.attrs.href === '/careers' || node.attrs.href === CURRENT_CAREER_PAGE_URL)).length > 0
}

const validateCurrentEmptyOpenings = html => {
  const doc = readNativeDocument(html)
  if (!matchesPublisher(html, doc, CURRENT_CAREERS_TITLE, CURRENT_CAREER_PAGE_URL)) return false

  const sections = doc.nodes(node => node.tag === 'section' && node.attrs.id === 'openings')
  if (sections.length !== 1 || doc.text(sections[0]) !== EMPTY_OPENINGS_TEXT) return false

  const notices = doc.nodes(node => node.attrs.role === 'status', sections[0])
  const links = doc.nodes(node => node.tag === 'a', sections[0])
  return notices.length === 1
    && doc.nodes(node => node.tag === 'p' && doc.text(node) === 'No posts available', notices[0]).length === 1
    && links.length === 1 && links[0].attrs.href === '#apply' && doc.text(links[0]) === 'Send your CV'
}

const runCurrent = async ({ fetchImpl = fetch, signal } = {}) => {
  const get = url => boundedDeclaredPublicGet(url, {
    signal,
    fetchImpl: (request, init) => fetchImpl(request, { ...init, credentials: 'omit', cache: 'no-store' }),
    overflowError: Error('ERAM public response exceeded the read boundary'),
  })
  const opening = await get(HOMEPAGE_URL)
  if (opening.url !== HOMEPAGE_URL || opening.status !== 308 || opening.headers.location !== CURRENT_HOMEPAGE_URL) {
    throw new Error(`ERAM HTTP ${opening.status} did not confirm the configured corporate redirect`)
  }

  const readHtml = async url => {
    const page = await get(url)
    if (page.status !== 200 || page.url !== url || !/^text\/html(?:;|$)/i.test(page.headers['content-type'] ?? '')) {
      throw new Error(`ERAM HTTP ${page.status} did not confirm ${url}`)
    }
    const html = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(page.bodyBase64, 'base64'))
    if (page.headers['cf-mitigated'] === 'challenge' || /cf-chl-|challenge-platform|verify you are human/i.test(html)) {
      throw Object.assign(new Error('ERAM public website returned an access challenge'), { abortRetries: true })
    }
    return html
  }

  for (const phase of ['opening', 'closing']) {
    if (!validateCurrentHomepage(await readHtml(CURRENT_HOMEPAGE_URL))) {
      throw new Error(`ERAM ${phase} homepage did not confirm the current public careers link`)
    }
    if (!validateCurrentEmptyOpenings(await readHtml(CURRENT_CAREER_PAGE_URL))) {
      throw new Error(`ERAM ${phase} careers page did not confirm an empty configured openings section`)
    }
  }

  return attachInventoryEvidence([], {
    status: 'verified-empty',
    surface: CURRENT_CAREER_PAGE_URL,
    firstParty: true,
    listingComplete: true,
    lifecycleCleanupAllowed: false,
    pagesFetched: 2,
    reportedTotal: 0,
    verifiedAt: new Date().toISOString(),
    reason: 'current-configured-ssr-openings-explicitly-empty-on-opening-and-closing',
  })
}

export const createEramScraper = () => ({
  async run({ fetchText, ...options } = {}) {
    if (!fetchText) return runCurrent(options)

    const homepageHtml = await fetchText(HOMEPAGE_URL)

    if (!validateCareerHomepage(homepageHtml)) {
      throw new Error('ERAM homepage no longer matches the verified official careers surface')
    }

    const careerPageHtml = await fetchText(CAREER_PAGE_URL)

    if (!validateNoOpeningsPage(careerPageHtml)) {
      throw new Error('ERAM careers page no longer exposes the expected no-openings page shape')
    }

    return []
  },
})

export const run = async (options) => createEramScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const jobs = await run()
  console.log(`ERAM jobs scraped: ${jobs.length}`)
}
