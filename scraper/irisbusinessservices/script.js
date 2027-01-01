import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { parse } from 'acorn'

import { kekaRosterSignature, readKekaIndiaInventory } from '../../scraper-support/shared/kekaPublicInventory.js'
import { readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { createCurrentDeclaredNativeRead, nativeContract } from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { IRIS_BUSINESS_SERVICES_CATALOG } from './catalog.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const PROVIDER_METADATA = IRIS_BUSINESS_SERVICES_CATALOG
export const SOURCE = PROVIDER_METADATA.source
export const COMPANY = PROVIDER_METADATA.companyName
export const CAREERS_URL = PROVIDER_METADATA.companyCareerPage
export const KEKA_BOARD_URL = PROVIDER_METADATA.kekaBoardUrl
export const KEKA_IDENTIFIER = PROVIDER_METADATA.kekaIdentifier
export const KEKA_CLIENT_URL = KEKA_BOARD_URL + 'api/embedjobs/js/' + KEKA_IDENTIFIER
export const KEKA_INFO_URL = KEKA_BOARD_URL + 'api/organization/default/careerportalinfo'
export const KEKA_JOBS_URL = KEKA_BOARD_URL + 'api/embedjobs/default/active/' + KEKA_IDENTIFIER

const EMPLOYER = 'IRIS RegTech Solutions Limited'
const check = (condition, message) => nativeContract(condition, 'IRIS Keka: ' + message)
const clean = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const isScript = node => node.tag === 'script' && !Object.hasOwn(node.attrs, 'nomodule')
  && /^(?:|module|(?:text|application)\/javascript)$/i.test(node.attrs.type || '')

function readEmbedConfig(document) {
  const scripts = document.nodes(node => isScript(node) && !node.attrs.src && node.raw?.includes('window.khConfig'))
  const declarations = []
  for (const script of scripts) {
    let program
    try { program = parse(script.raw, { ecmaVersion: 'latest', sourceType: script.attrs.type === 'module' ? 'module' : 'script' }) }
    catch { return null }
    for (const statement of program.body) {
      const assignment = statement.expression
      const left = assignment?.left
      if (assignment?.type !== 'AssignmentExpression' || left?.type !== 'MemberExpression'
        || left.computed || left.object?.name !== 'window' || left.property?.name !== 'khConfig') continue
      if (assignment.operator !== '=' || assignment.right.type !== 'ObjectExpression') return null
      const properties = assignment.right.properties
      if (!properties.every(property => property.type === 'Property' && !property.computed && property.kind === 'init'
        && property.value?.type === 'Literal' && typeof property.value.value === 'string')) return null
      const entries = properties.map(property => [property.key.name ?? property.key.value, property.value.value])
      if (new Set(entries.map(([key]) => key)).size !== entries.length) return null
      declarations.push(Object.fromEntries(entries))
    }
  }
  return declarations.length === 1 ? declarations[0] : null
}

export const hasOfficialCareersSignal = (html = '') => {
  const page = readNativeDocument(html)
  const [root] = page.nodes(node => node.tag === 'root')
  const documents = (root?.children || []).filter(node => node.tag === 'html')
  const heads = documents.length === 1 ? documents[0].children.filter(node => node.tag === 'head') : []
  const titles = heads.length === 1 ? heads[0].children.filter(node => node.tag === 'title') : []
  if (titles.length !== 1 || clean(titles[0].raw) !== 'Current Openings | ' + EMPLOYER) return false
  if (page.nodes(node => node.tag === 'base').length || page.nodes(node => node.attrs.id === 'khembedjobs').length !== 1
    || page.nodes(node => isScript(node) && node.attrs.src === KEKA_CLIENT_URL).length !== 1) return false
  const config = readEmbedConfig(page)
  return config?.identifier === KEKA_IDENTIFIER && config.domain === KEKA_BOARD_URL
    && config.targetContainer === '#khembedjobs' && (config.portalName ?? 'default') === 'default'
}

const activeListRoute = /\bfetch\s*\(\s*khConfig\.domain\s*\+\s*\x60api\/embedjobs\/\$\{portalName\}\/active\/\x60\s*\+\s*khConfig\.identifier\s*\)/
const accountRoute = /\bfetch\s*\(\s*khConfig\.domain\s*\+\s*\x60api\/organization\/\$\{portalName\}\/careerportalinfo\x60\s*\)/
const defaultPortal = /\bportalName\s*=\s*khConfig\.portalName\s*\?\?\s*['"]default['"]/

const readInventory = rows => readKekaIndiaInventory(rows, {
  check, source: SOURCE, company: COMPANY, careersUrl: CAREERS_URL, companyDomain: PROVIDER_METADATA.companyDomain,
  boardUrl: KEKA_BOARD_URL, applicationPath: 'applyjob/', requisitionFromPostingId: true,
})

export const extractKekaJobs = payload => readInventory(payload).jobs

const rosterSignature = kekaRosterSignature

export const createIrisBusinessServicesScraper = () => ({
  async run(options = {}) {
    const { fetchText, fetchJson, now = () => new Date().toISOString() } = options
    const allowed = new Set([CAREERS_URL, KEKA_CLIENT_URL, KEKA_INFO_URL, KEKA_JOBS_URL])
    const io = createCurrentDeclaredNativeRead(SOURCE, url => allowed.has(url), options)
    let pagesFetched = 0
    const load = async (url, injected, json = false) => {
      io.signal.throwIfAborted()
      const value = injected
        ? await injected(url, { signal: io.signal })
        : json ? io.json(await io.read(url)) : (await io.read(url)).originalText
      io.signal.throwIfAborted()
      pagesFetched++
      return value
    }
    check(hasOfficialCareersSignal(await load(CAREERS_URL, fetchText)), 'first-party Keka handoff changed')
    const client = await load(KEKA_CLIENT_URL, fetchText)
    check(activeListRoute.test(client) && accountRoute.test(client) && defaultPortal.test(client),
      'declared embed client no longer reads the registered active roster')

    const info = await load(KEKA_INFO_URL, fetchJson, true)
    check(info?.name === EMPLOYER && info?.careersPortalDomain === new URL(KEKA_BOARD_URL).hostname, 'tenant identity changed')
    const opening = await load(KEKA_JOBS_URL, fetchJson, true)
    const { jobs, unresolved } = readInventory(opening)
    const signature = rosterSignature(opening)
    check(hasOfficialCareersSignal(await load(CAREERS_URL, fetchText)), 'first-party Keka handoff changed during extraction')
    const closing = await load(KEKA_JOBS_URL, fetchJson, true)
    readInventory(closing)
    check(signature === rosterSignature(closing), 'closing active roster changed during extraction')

    const verifiedAt = new Date(now()).toISOString()
    const result = jobs.map(job => ({ ...job, scrapedAt: verifiedAt }))
    attachSourceObservationEvidence(result, {
      source: SOURCE, recordKind: 'vacancy-rows', observedRecordCount: opening.length,
      observedVacancyCount: opening.length, sourceScopeComplete: false,
    })
    return attachInventoryEvidence(result, {
      status: opening.length === 0 ? 'verified-empty' : unresolved ? 'discovery-only' : 'complete-inventory',
      surface: CAREERS_URL, firstParty: true, listingComplete: unresolved === 0, lifecycleCleanupAllowed: false,
      pagesFetched, reportedTotal: opening.length === 0 ? 0 : null,
      indiaFacetCount: unresolved ? null : result.length, verifiedAt,
      reason: unresolved ? 'iris-keka-active-roster-has-unresolved-worksites' : 'iris-keka-reconciled-active-roster',
    })
  },
})

export const run = async (options = {}) => createIrisBusinessServicesScraper().run(options)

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
