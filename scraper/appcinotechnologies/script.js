import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { readOwnedCurrentDocument } from '../../scraper-support/native-sources/currentNativeCriteria20261106.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

import { APPCINO_TECHNOLOGIES_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = APPCINO_TECHNOLOGIES_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const VERIFIED_ON = PROVIDER_METADATA.verifiedOn

export const ACQUISITION_URL = PROVIDER_METADATA.parentAcquisitionURL
const careersTitle = 'Join Xebia: Top Digital Experts Wanted | People-First Culture'
const acquisitionTitle = 'Global IT Consultancy Firm Xebia Group Acquires Appcino | Xebia'
const failure = message => firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap', sourceScopeComplete: false })

export const hasParentCareersHubSignal = (html = '') => {
  const normalized = String(html).replace(/\s+/g, ' ')

  return (
    normalized.includes('<title>Careers | Xebia</title>')
    || normalized.includes('<title>Join Xebia: Top Digital Experts Wanted | People-First Culture</title>')
  )
    && (normalized.includes('Become a Xebian') || normalized.includes('Join us!'))
    && normalized.includes('Open Positions')
    && normalized.includes('North America (USA / Canada)')
}

export const hasAppcinoSpecificInventory = (html = '') =>
  /Appcino Jobs|Appcino Careers|Jaipur, India|itemtype=["']https:\/\/schema\.org\/JobPosting/i.test(String(html))

function readXebiaDocument(html, url, title, heading) {
  const document = readOwnedCurrentDocument(html, { failure, title, canonical: url })
  const headings = document.nodes.filter(node => !node.inert && node.tag === 'h1').map(node => document.raw.text(node))
  if (headings.length !== 1 || headings[0] !== heading) throw failure('The official Xebia page heading changed')

  const records = document.nodes.filter(node => !node.inert && node.tag === 'script' && node.attrs.type === 'application/ld+json')
    .flatMap(node => {
      let model
      try { model = JSON.parse(node.raw) } catch { throw failure('The official Xebia structured publisher data changed') }
      return Array.isArray(model?.['@graph']) ? model['@graph'] : [model]
    })
  const organizations = records.filter(record => record?.['@type'] === 'Organization')
  if (!organizations.length || organizations.some(record => record.name !== 'Xebia' || record['@id'] !== 'https://xebia.com/#organization'
    || !['https://xebia.com', 'https://xebia.com/'].includes(record.url))) {
    throw failure('The official Xebia publisher identity is unresolved')
  }
  return { document, records }
}

export const createAppcinoTechnologiesScraper = () => ({
  async run(options = {}) {
    if (options.fetchText !== undefined) {
      const html = await options.fetchText(CAREERS_URL)
      if (!hasParentCareersHubSignal(html) || hasAppcinoSpecificInventory(html)) {
        throw new Error('The verified Appcino recruiting surface no longer matches the trusted Xebia-hub sentinel')
      }
      return []
    }
    const reader = createCurrentNativeReader(options, { source: SOURCE, admitted: [[CAREERS_URL, 'html'], [ACQUISITION_URL, 'html']] })
    try {
      for (const phase of ['opening', 'closing']) {
        const careers = await reader.read(CAREERS_URL)
        const { document, records } = readXebiaDocument(careers.body, CAREERS_URL, careersTitle, 'Careers')
        const opens = document.nodes.some(node => !node.inert && node.tag === 'h2' && document.raw.text(node) === 'Open Positions')
        if (!opens) throw failure(`The ${phase} Xebia recruiting section changed`)
        const appcinoRole = records.some(record => record?.['@type'] === 'JobPosting' && /\bAppcino\b/i.test(record.hiringOrganization?.name ?? ''))
        const appcinoLink = document.nodes.filter(node => !node.inert && node.tag === 'a').some(node => {
          const declaration = document.raw.text(node) + ' ' + (node.attrs.href ?? '')
          return /\bAppcino\b/i.test(declaration) && /\b(?:careers?|jobs?|vacanc(?:y|ies)|openings?|apply)\b/i.test(declaration)
        })
        if (appcinoRole || appcinoLink) throw failure('An Appcino vacancy declaration needs direct inventory review')

        const acquisition = await reader.read(ACQUISITION_URL)
        readXebiaDocument(acquisition.body, ACQUISITION_URL, acquisitionTitle, 'Global IT consultancy firm Xebia Group acquires Appcino')
      }
      return attachInventoryEvidence([], { status: 'coverage-gap', surface: CAREERS_URL, firstParty: false, listingComplete: false,
        reportedTotal: null, indiaFacetCount: null, pagesFetched: reader.stats().requests, verifiedAt: new Date().toISOString(),
        lifecycleCleanupAllowed: false, reason: 'The verified parent Careers page provides Xebia recruiting context. Current Appcino vacancy coverage is unverified.' })
    } finally {
      reader.close()
    }
  },
})

export const run = async (options = {}) => createAppcinoTechnologiesScraper().run(options)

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
