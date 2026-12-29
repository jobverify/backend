import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {createCurrentReader,need} from './currentRead20261117.js'
const SOURCE = 'petrustechnologiespvtltd'
const HOME = 'https://www.petrustechnologies.com/'
const historical = JSON.parse(readFileSync(new URL('./reviewedCurrent20261117.json', import.meta.url), 'utf8'))
const deployments = [historical.documents, [
  { url: HOME, sha256: '71d90e39c158047b7851700f68c0010c5a823c7ff9f8d143bc3b8037ec296c0e' },
  { url: HOME + 'assets/index-D7V5IqPg.js', sha256: '6664016b06c5c6671a668bbfad068417bcfdda0cfdd75ba21374863c505f3d06' },
]]
const holds = ['current-product-SPA-and-complete-declared-module-not-employer-hiring-inventory',
  'no-reviewed-native-employment-route-role-country-criteria-or-application-model',
  'runtime-rendering-marketing-route-dependencies-and-company-inventory-scope-unqualified']

export async function runCurrentPetrus(options={}){
 const io = createCurrentReader(options, [[HOME, 'html'], ...deployments.map(([, module]) => [module.url, 'js'])], { maxReads: 4 })
 try{
  const acquire = async () => {
   const home = await io.read(HOME), doc = readNativeDocument(home.text)
   const deployment = deployments.find(([publication]) => publication.sha256 === home.sha256)
   need(deployment && isDeepStrictEqual(activeHead(home.text).titles, ['Petrus | Transform Manufacturing with Industrial Intelligence'])
    && !doc.nodes(node => node.tag === 'base').length, 'current whole product publisher shell changed')
   const [, module] = deployment
   const modules = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module' && node.attrs.src)
    .map(node => new URL(node.attrs.src, HOME).href)
   need(isDeepStrictEqual(modules, [module.url]), 'current complete declared product module cohort changed')
   const programme = await io.read(module.url)
   need(programme.sha256 === module.sha256, 'complete reviewed product/native route module changed')
   return { home: { url: HOME, body: home.text }, programme: { url: module.url, body: programme.text } }
  }
  const opening=await acquire(),closing=await acquire();need(isDeepStrictEqual(opening,closing),'whole raw product publisher/module closing changed');io.check()
  const jobs=attachInventoryEvidence([],{status:'discovery-only',surface:HOME,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:holds.join('; ')})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,observedEmployerVacancyCount:null,companyGlobalTotal:null,companyIndiaTotal:null,fullNativeClosingEqual:true,originalModels:{opening,closing},holds,acquisition:io.stats()},configurable:true});io.check();return jobs
 }finally{io.close()}
}
