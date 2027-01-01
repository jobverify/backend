import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261117.js'
import {HOME,PROFILE,isRecruitingNoticeURL,readRecruitingProfile,readRecruitingNotice} from './recruitingNotices.js'
const SOURCE = 'petrustechnologiespvtltd'
const historical = JSON.parse(readFileSync(new URL('./reviewedCurrent20261117.json', import.meta.url), 'utf8'))
const deployments = [historical.documents, [
  { url: HOME, sha256: '71d90e39c158047b7851700f68c0010c5a823c7ff9f8d143bc3b8037ec296c0e' },
  { url: HOME + 'assets/index-D7V5IqPg.js', sha256: '6664016b06c5c6671a668bbfad068417bcfdda0cfdd75ba21374863c505f3d06' },
]]
const holds = ['current-product-SPA-and-complete-declared-module-not-employer-hiring-inventory',
  'no-reviewed-native-employment-route-role-country-criteria-or-application-model',
  'runtime-rendering-marketing-route-dependencies-and-company-inventory-scope-unqualified']
const declaredProductModule = /^https:\/\/www\.petrustechnologies\.com\/assets\/index-[a-z\d_-]+\.js$/i
const activeProfileLink = 'href:' + JSON.stringify(PROFILE) + ',target:"_blank",rel:"noreferrer","aria-label":"LinkedIn"'

async function collectRecruitingNotices(io, acquire, opening, scrapedAt) {
 const notices = readRecruitingProfile((await io.read(PROFILE)).text)
 const jobs = [], endedNotices = [], heldNotices = []
 for (const notice of notices) {
  io.allowNativeDetail(notice.url)
  const detail = await io.read(notice.url)
  let outcome
  try { outcome = readRecruitingNotice(detail.text, notice, scrapedAt) }
  catch (error) {
   if (!error.softFailure && error.code !== 'NATIVE_HTML_SHAPE' && !(error instanceof SyntaxError)) throw error
   io.check()
   outcome = { reason: 'role-notice-unreconciled' }
  }
  if (outcome.job) jobs.push(outcome.job)
  else if (outcome.reason === 'walk-in-ended') endedNotices.push({ id: notice.id, url: notice.url, reason: outcome.reason })
  else heldNotices.push({ id: notice.id, url: notice.url, reason: outcome.reason })
 }
 const closing = await acquire()
 need(isDeepStrictEqual(opening, closing), 'own corporate recruiting handoff changed during closing read')
 const closingNotices = readRecruitingProfile((await io.read(PROFILE)).text)
 need(isDeepStrictEqual(notices, closingNotices), 'public recruiting notices changed during closing read')
 const acquisition = io.stats()
 attachSourceObservationEvidence(jobs, { source: SOURCE, recordKind: 'vacancy-rows',
  observedRecordCount: jobs.length, observedVacancyCount: jobs.length, sourceScopeComplete: false })
 attachInventoryEvidence(jobs, { status: 'coverage-gap', surface: PROFILE, firstParty: true, listingComplete: false,
  pagesFetched: acquisition.requests, reportedTotal: null, indiaFacetCount: null, verifiedAt: scrapedAt, lifecycleCleanupAllowed: false,
  reason: 'Corroborated employer recruiting notices and role details. Complete company vacancy coverage is unknown.' })
 Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: {
  ...jobs.nativeCollectionEvidence, sourceScopeComplete: false, lifecycleCleanupAllowed: false, closingNoticesMatch: true,
  observedRecruitingNoticeCount: notices.length, verifiedIndiaRoleCount: jobs.length, endedNotices, heldNotices,
  companyGlobalTotal: null, companyIndiaTotal: null, acquisition,
 } })
 io.check()
 return jobs
}

export async function runCurrentPetrus(options={}){
 const io = createCurrentReader(options, [[HOME, 'html'], [PROFILE, 'html']], {
  maxReads: 18, roleURL: isRecruitingNoticeURL, scriptURL: url => declaredProductModule.test(url),
 })
 try{
  const acquire = async () => {
   const home = await io.read(HOME), doc = readNativeDocument(home.text)
   const deployment = deployments.find(([publication]) => publication.sha256 === home.sha256)
   need(isDeepStrictEqual(activeHead(home.text).titles, ['Petrus | Transform Manufacturing with Industrial Intelligence'])
    && !doc.nodes(node => node.tag === 'base').length, 'current whole product publisher shell changed')
   const modules = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module' && node.attrs.src)
    .map(node => new URL(node.attrs.src, HOME).href)
   const [moduleURL] = modules
   need(modules.length === 1 && declaredProductModule.test(moduleURL), 'current complete declared product module cohort changed')
   if (deployment) need(moduleURL === deployment[1].url, 'reviewed product module URL changed')
   else need(doc.nodes(node => node.tag === 'div' && node.attrs.id === 'root').length === 1, 'current Petrus product shell is incomplete')
   io.allowNativeScript(moduleURL)
   const programme = await io.read(moduleURL)
   if (deployment) need(programme.sha256 === deployment[1].sha256, 'complete reviewed product/native route module changed')
   else need(programme.text.includes('Petrus Technologies Pvt. Ltd. All rights reserved.') && programme.text.includes(activeProfileLink),
    'active Petrus employer profile link is missing from the current product module')
   return { home: { url: HOME, body: home.text }, programme: { url: moduleURL, body: programme.text }, hasActiveProfile: !deployment }
  }
  const opening=await acquire()
  if (opening.hasActiveProfile) {
   const scrapedAt = new Date((options.now ?? Date.now)()).toISOString()
   return await collectRecruitingNotices(io, acquire, opening, scrapedAt)
  }
  const closing=await acquire();need(isDeepStrictEqual(opening,closing),'whole raw product publisher/module closing changed');io.check()
  const jobs=attachInventoryEvidence([],{status:'discovery-only',surface:HOME,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:holds.join('; ')})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,observedEmployerVacancyCount:null,companyGlobalTotal:null,companyIndiaTotal:null,fullNativeClosingEqual:true,originalModels:{opening,closing},holds,acquisition:io.stats()},configurable:true});io.check();return jobs
 }finally{io.close()}
}
