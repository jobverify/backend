import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261117.js'
const SOURCE='talenttechservicesots',HOME='https://talenttechservices.com/',CONTACT=HOME+'contact.html'
const readProfile = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'))
const historical = readProfile('./reviewedCurrent20261117.json')
const current = readProfile('./reviewedCurrent20261229.json')
const holds=['generic-staffing-job-seeker-intake-not-identified-employer-vacancy-inventory','TalentBridge-template-current-Talent-Tech-brand-and-OTS-legal-role-employer-unqualified','form-has-no-authored-action-method-or-reviewed-submission-handler-application-unqualified','applicant-preferences-employer-position-counts-US-office-markets-not-role-country-or-jobs','rendering-dependency-and-company-inventory-membership-unqualified']
const currentHolds = ['staffing-services-and-general-contact-context', 'employer-vacancy-country-and-company-inventory-unverified']
const one=(nodes,label)=>{need(nodes.length===1,'expected one '+label);return nodes[0]}

function reviewedDocument(page, profile) {
 const doc = readNativeDocument(page.text)
 need(page.sha256 === profile.sha256 && isDeepStrictEqual(activeHead(page.text).titles, profile.titles)
  && !doc.nodes(node => node.tag === 'base').length, 'whole current staffing publisher/form/inline-programme profile changed')
 return doc
}

export async function runCurrentTalentTech(options={}){
 const pages = new Set([...historical.documents, ...current.documents].map(document => document.url))
 const admitted = Array.from(pages, url => [url, 'html'])
 admitted.push([current.module.url, 'js'])
 const io = createCurrentReader(options, admitted, { maxReads: 10 })
 try{
  const acquireHistorical = async first => {const originals=[];let contact
   for (const expected of historical.documents) {
    const { url } = expected
    const page = url === HOME && first ? first : await io.read(url)
    const doc = reviewedDocument(page, expected)
    const links = doc.nodes(node => node.tag === 'a' && doc.text(node) === 'Find Work')
    need(links.length > 0 && links.every(node => new URL(node.attrs.href, url).href === CONTACT), 'current own job-seeker handoff changed')
    originals.push({ url, body: page.text })
    if (url === CONTACT) contact = doc
   }
   const tab=one(contact.nodes(n=>n.tag==='button'&&contact.hasClass(n,'contact-tab')&&n.attrs['data-tab']==='seeker'),'native job-seeker tab'),panel=one(contact.nodes(n=>n.attrs.id==='seeker-form'&&contact.hasClass(n,'contact-form-panel')),'native job-seeker panel');need(contact.text(tab)==="I'm a Job Seeker"&&panel.attrs.id===tab.attrs['data-tab']+'-form','native job-seeker tab/panel identity changed');const form=one(contact.nodes(n=>n.tag==='form',panel),'complete native job-seeker form'),heading=one(contact.nodes(n=>/^h[1-6]$/.test(n.tag)&&contact.text(n)==='Start Your Job Search',panel),'authored job-seeker heading'),record={nativeId:panel.attrs.id,nativeIdKind:'publisher-dom-intake-panel-id',jobId:null,requisitionId:null,recordKind:'hiring-signal',title:contact.text(heading),sourceUrl:CONTACT,applyUrl:null,country:null,city:null,postingDate:null,sourceDescription:contact.text(panel),sourceDetailComplete:false,sourceEmployerQualified:false,sourceApplicationQualified:false,originalTab:structuredClone(tab),originalApplicationForm:structuredClone(form),originalModel:structuredClone(panel)};return{originals,record}
  }
  const acquireCurrent = async first => {
   const originals = []
   for (const expected of current.documents) {
    const { url } = expected
    const page = url === HOME && first ? first : await io.read(url)
    const doc = reviewedDocument(page, expected)
    const modules = doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module' && node.attrs.src)
     .map(node => new URL(node.attrs.src, url).href)
    need(isDeepStrictEqual(modules, [current.module.url]), 'current staffing module declaration changed')
    originals.push({ url, body: page.text })
   }
   const program = await io.read(current.module.url)
   need(program.sha256 === current.module.sha256, 'complete current staffing module changed')
   originals.push({ url: current.module.url, body: program.text })
   return { originals, record: null }
  }
  const first = await io.read(HOME)
  const isCurrent = first.sha256 === current.documents[0].sha256
  const acquire = isCurrent ? acquireCurrent : acquireHistorical
  const opening = await acquire(first), closing = await acquire()
  need(isDeepStrictEqual(opening,closing),'whole raw staffing publisher/intake/preferences/questions/form closing changed')
  io.check()
  const records = opening.record ? [opening.record] : []
  const retainedHolds = isCurrent ? currentHolds : holds
  const counts = {source:SOURCE,recordKind:'hiring-signals',observedRecordCount:records.length,observedVacancyCount:0,
   sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null}
  const jobs = attachInventoryEvidence([], {status:'discovery-only',surface:isCurrent ? current.documents.at(-1).url : CONTACT,
   firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,
   lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:retainedHolds.join('; ')})
  attachSourceObservationEvidence(jobs,counts)
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{...counts,lifecycleCleanupAllowed:false,
   fullNativeClosingEqual:true,records,originalModels:{opening,closing},holds:retainedHolds,acquisition:io.stats()},configurable:true})
  io.check()
  return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,failedAcquisition:true,acquisition:io.stats()},configurable:true});options.signal?.throwIfAborted();if(!Number.isInteger(error?.status)&&!Number.isInteger(error?.httpStatus))io.check();throw error}finally{io.close();options.signal?.throwIfAborted()}
}
