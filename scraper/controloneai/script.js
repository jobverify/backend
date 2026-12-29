import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { activeHead, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { fetchTextWithRetry } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const CAREER_PAGE_URL = 'https://www.controlone.ai/'
export const ABOUT_URL = 'https://www.controlone.ai/about'
export const TRANSFORM_URL = 'https://www.controlone.ai/one-transform'

const recruitmentLabel = /\b(?:careers?|join our team|job openings?|current openings|job opportunities|open positions|apply now)\b/i

export const hasCareerPageSignal = (html) => /Join Our Team|Careers|Control One Logistics Private Limited/i
  .test(String(html ?? ''))

export const hasNoPublicListingsSignal = (html) => /Join Our Team[\s\S]*Careers[\s\S]*contact@controlone\.ai/i
  .test(String(html ?? ''))
  || (
    /<title>\s*Control One \|\s*AI Startup\s*<\/title>/i.test(String(html ?? ''))
    && /Join Our team/i.test(String(html ?? ''))
    && /ONE Transform Program/i.test(String(html ?? ''))
    && !/"@type"\s*:\s*"JobPosting"|boards\.greenhouse\.io|jobs\.lever\.co|workdayjobs|smartrecruiters|darwinbox/i
      .test(String(html ?? ''))
  )

const coverageError = (message) => Object.assign(Error(message), {
  failureKind: 'coverage_gap', abortRetries: true, lifecycleCleanupAllowed: false,
})

const currentPublisher = async ({ fetchImpl, signal }) => {
  const read = async (url, titlePattern) => {
    const page = await fetchTextWithRetry(url, {
      fetchImpl, signal, label: 'controloneai', timeoutMs: 15000, attempts: 1,
      redirect: 'manual', credentials: 'omit', includeResponseMetadata: true,
    })
    const document = readNativeDocument(page.html)
    const titles = activeHead(page.html).titles
    const canonicals = document.nodes(node => node.tag === 'link' && node.attrs.rel === 'canonical')
    const canonical = canonicals.length === 1 ? canonicals[0].attrs.href : null
    const hrefs = document.nodes(node => node.tag === 'a' && typeof node.attrs.href === 'string')
      .map(node => node.attrs.href).filter(href => URL.canParse(href, url)).map(href => new URL(href, url).href)
    if (page.status !== 200 || page.url !== url || titles.length !== 1 || !titlePattern.test(titles[0])
      || !URL.canParse(canonical) || new URL(canonical).href !== url || !hrefs.includes('mailto:contact@controlone.ai')) {
      throw coverageError(`Control One verified corporate page changed: ${url}`)
    }

    const recruitingLabel = document.nodes(node => /^(a|button|h[1-6])$/.test(node.tag))
      .some(node => recruitmentLabel.test(document.text(node)))
    const recruitingUrl = hrefs.some(href => /\/(?:careers?|jobs?|recruitment)(?:[\/#?]|$)/i.test(new URL(href).pathname))
    if (recruitingLabel || recruitingUrl || activeRecruitmentNavigationDeclarations(page.html).length
      || /"@type"\s*:\s*"JobPosting"|boards\.greenhouse\.io|jobs\.lever\.co|myworkdayjobs\.com|smartrecruiters\.com/i.test(page.html)) {
      throw coverageError(`Control One corporate page now exposes a hiring declaration: ${url}`)
    }
    return hrefs
  }

  const links = await read(CAREER_PAGE_URL, /^Control One AI\s*\|/i)
  if (!links.includes(ABOUT_URL) || !links.includes(TRANSFORM_URL)) {
    throw coverageError('Control One verified corporate navigation changed')
  }
  await read(ABOUT_URL, /^About\s*\|\s*Control One AI$/i)
  await read(TRANSFORM_URL, /^ONE Transform\s*\|\s*Control One AI$/i)

  return attachInventoryEvidence([], {
    status: 'coverage-gap', surface: CAREER_PAGE_URL, firstParty: true, listingComplete: false,
    lifecycleCleanupAllowed: false, pagesFetched: 3, reportedTotal: null, indiaFacetCount: null,
    verifiedAt: new Date().toISOString(), reason: 'control-one-current-corporate-publisher',
  })
}

export const createControlOneAiScraper = () => ({
  async run({ fetchText, ...options } = {}) {
    if (!fetchText) return currentPublisher(options)

    const html = await fetchText(CAREER_PAGE_URL)

    if (!hasCareerPageSignal(html)) {
      throw new Error('Control One careers page no longer matches the official public site')
    }

    if (!hasNoPublicListingsSignal(html)) {
      throw new Error('Control One public site now appears to expose a different hiring flow')
    }

    return []
  },
})

export const run = async (options) => createControlOneAiScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, 'controloneai')
  }
}
