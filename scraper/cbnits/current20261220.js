import {createHash} from 'node:crypto'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

// Entire observed entities, not snippet matches. The career chunk's module
// 64792 imports 85552.Gp, starts at page=1/all/all, selects the returned array,
// stores it with t(c), and renders e.map into /career/{encoded _id} cards.
// Module 85552.Gp serializes GET_CAREER_POST + '/' + page and optional filters;
// 61205 supplies career/getallCareerPost; 19046.ZL uses anonymous Axios.get
// against https://api.cbnits.com/api/v1. No browser or publisher JS executes.
// Pins follow static review of both entire programs and the captured HTML.
// Other browser dependencies remain unread: these proofs NEVER establish
// browser equivalence, complete company inventory, country totals or cleanup.
export const CURRENT_ENTITIES=Object.freeze([
 Object.freeze({url:'https://www.cbnits.com/career/',bytes:59637,sha256:'ff415a20f56350f883b7fad6b806118bd700003fc30d30cfb962ef978e06dc61'}),
 Object.freeze({url:'https://www.cbnits.com/_next/static/chunks/pages/career-dba823b2d117a029.js',bytes:11710,sha256:'d70c2c7f5af18010555bb4fd89e7f54a56c17109ed88d351263bfe00a88cf4aa'}),
 Object.freeze({url:'https://www.cbnits.com/_next/static/chunks/275-bcd724d24f4395ab.js',bytes:11012,sha256:'30393e89ab83f8d47e4c81c64ecd6f87b9469c294fa11b48e7166bda7ad6cc4c'}),
 Object.freeze({url:'https://api.cbnits.com/api/v1/career/getallCareerPost/1'}),
])
const DECEMBER_29_ENTITIES=Object.freeze([
 Object.freeze({url:CURRENT_ENTITIES[0].url,bytes:59637,sha256:'054446f83e650839863b3c6fb6571608b721b47b86c79ffd8817995a5c4693b0'}),
 CURRENT_ENTITIES[1],
 Object.freeze({url:'https://www.cbnits.com/_next/static/chunks/275-f18f64434931d907.js',bytes:10998,sha256:'987bc2b8b50b285a9b39f1d19f8891b6d9bc023f82b6e251197d893712c61250'}),
 CURRENT_ENTITIES[3],
])
const reviewedCohorts=[DECEMBER_29_ENTITIES,CURRENT_ENTITIES]
export const isCurrentCareerBundleURL=url=>url===CURRENT_ENTITIES[1].url
const fail=message=>{throw Object.assign(Error('CBNITS current '+message),{failureKind:'coverage_gap',abortRetries:true})}
const hasReviewedBytes=(text,profile)=>typeof text==='string'&&Buffer.byteLength(text,'utf8')===profile.bytes
 && createHash('sha256').update(text).digest('hex')===profile.sha256
const qualify=(text,index,profile)=>{
 if(typeof text!=='string')fail('entity is not original text')
 if(index===3){
  let value
  try{value=JSON.parse(text)}catch{fail('native page is not JSON')}
  if(!value||Array.isArray(value)||Object.keys(value).sort().join(',')!=='data,success'
   ||value.success!==true||!Array.isArray(value.data)||value.data.length!==0)fail('native page requires a newly reviewed inventory contract')
  return
 }
 if(!hasReviewedBytes(text,profile))fail('whole document/program cohort changed')
}

export const runCurrentCareerView=async({html,bundle,fetchText,check,now})=>{
 const requests=[],audit={source:'cbnits',recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,
  sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,lifecycleCleanupAllowed:false,
  browserEquivalent:false,requests,closingMatched:false,
  qualification:'Reviewed current static career page/route/helper with anonymous empty first API page; unread browser dependencies and company scope remain held'}
 let cohort=CURRENT_ENTITIES
 const record=(raw,index,phase)=>{
  requests.push({url:cohort[index].url,phase,raw});check()
  if(index===0&&phase==='opening')cohort=reviewedCohorts.find(candidate=>hasReviewedBytes(raw,candidate[0]))??CURRENT_ENTITIES
  qualify(raw,index,cohort[index]);check()
 }
 try{
  record(html,0,'opening');record(bundle,1,'opening')
  record(await fetchText(cohort[2].url),2,'opening')
  record(await fetchText(cohort[3].url),3,'opening')
  for(let index=0;index<4;index++)record(await fetchText(cohort[index].url),index,'closing')
  audit.closingMatched=true
  const jobs=attachInventoryEvidence([],{
   status:'discovery-only',surface:cohort[0].url,firstParty:true,listingComplete:false,
   lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:null,indiaFacetCount:null,
   verifiedAt:now(),reason:'reviewed-current-careers-api-first-page-empty-company-and-browser-scope-unproven',
  })
  check();attachSourceObservationEvidence(jobs,audit)
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  check();return jobs
 }catch(error){
  // Opaque caller reasons keep exact identity and must never be decorated.
  check()
  if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true})
  throw error
 }
}
