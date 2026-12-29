import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { SHELL_RECHARGE_SOLUTIONS_CATALOG } from './catalog.js'
import { runCurrentPublisherHandoff } from '../../scraper-support/native-sources/currentPublisherHandoff.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = SHELL_RECHARGE_SOLUTIONS_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const HOMEPAGE_URL = PROVIDER_METADATA.homepageUrl
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

export const RECHARGE_WWW_CAREERS_URL = 'https://www.shellrecharge.com/careers'
export const SHELL_GROUP_REDIRECT_URL = 'https://shell.com/'
export const SHELL_GROUP_URL = 'https://www.shell.com/'

export const hasOfficialHomepageSignal = (html = '') => {
  const page = String(html ?? '')

  return page.includes('Elektrisch opladen | Shell Nederland')
    && page.includes('Shell Recharge')
}

export const hasGenericShellCareersSignal = (html = '') => {
  const page = String(html ?? '')

  return page.includes('<title>Shell Global</title>')
    && page.includes('application-name" content="Shell Global')
}

const currentProfile = {
  source: SOURCE,
  urls: [CAREERS_URL, RECHARGE_WWW_CAREERS_URL, SHELL_GROUP_REDIRECT_URL, SHELL_GROUP_URL],
  redirects: [[CAREERS_URL, 307, RECHARGE_WWW_CAREERS_URL], [RECHARGE_WWW_CAREERS_URL, 301, SHELL_GROUP_REDIRECT_URL],
    [SHELL_GROUP_REDIRECT_URL, 301, SHELL_GROUP_URL]],
  async observe({ readDocument, requireRedirect, requireScope }) {
    await requireRedirect(CAREERS_URL, RECHARGE_WWW_CAREERS_URL, 'The Shell Recharge Careers canonical host changed')
    await requireRedirect(RECHARGE_WWW_CAREERS_URL, SHELL_GROUP_REDIRECT_URL, 'Shell Recharge Careers no longer declares the Shell group homepage')
    await requireRedirect(SHELL_GROUP_REDIRECT_URL, SHELL_GROUP_URL, 'The Shell group canonical homepage changed')
    const { titles, metas, document } = await readDocument(SHELL_GROUP_URL)
    requireScope(titles.length === 1 && titles[0] === 'Shell Global'
      && metas.some(meta => meta.name === 'application-name' && meta.content === 'Shell Global'),
    'The declared group homepage no longer identifies Shell Global')
    const employerRecruiting = document.nodes(node => node.tag === 'a')
      .some(node => /\bshell recharge(?: solutions)?\b/i.test(document.text(node))
        && /\b(?:careers|jobs|vacancies|openings)\b/i.test(document.text(node)))
    requireScope(!employerRecruiting, 'The Shell group now declares a Shell Recharge recruiting link requiring employer-scope verification')
    return { surface: SHELL_GROUP_URL, reason: 'shell-group-publisher-shell-recharge-employer-scope-unverified',
      observations: { publisher: 'Shell Global', shellRechargeEmployerScopeVerified: false } }
  },
}

export const createShellRechargeSolutionsScraper = () => ({
  async run(options = {}) {
    const { fetchText } = options
    if (!fetchText) return runCurrentPublisherHandoff(options, currentProfile)
    const homepageHtml = await fetchText(HOMEPAGE_URL)
    if (!hasOfficialHomepageSignal(homepageHtml)) {
      throw new Error('Shell Recharge Solutions homepage no longer matches the verified brand surface')
    }

    const careersHtml = await fetchText(CAREERS_URL)
    if (!hasGenericShellCareersSignal(careersHtml)) {
      throw new Error('Shell Recharge Solutions careers route no longer matches the verified generic Shell surface')
    }

    return []
  },
})

export const run = async (options = {}) => createShellRechargeSolutionsScraper().run(options)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const isDryRun = process.argv.includes('--dry-run')
  const jobs = await run()

  if (isDryRun) {
    saveToFile(jobs, path.join(currentDir, 'jobs.json'))
  } else {
    await saveToDB(jobs, SOURCE)
  }
}
