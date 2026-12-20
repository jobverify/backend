import fs from 'node:fs'
import {document} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {createCurrentReader,need} from './currentRead20261220.js'
const profile=JSON.parse(fs.readFileSync(new URL('./currentProfile20261220.json',import.meta.url)))
export async function runCurrentPublication(options,entry){
 const io=createCurrentReader(options,[[profile.homepage.url,'html'],[profile.module.url,'script'],[profile.stylesheet.url,'stylesheet']],{entry,maxReads:4})
 const audit={source:'capovex',rawDocuments:[],publicationType:'unreviewed-client-rendered-public-site',
  companyIndiaTotal:null,companyGlobalTotal:null,qualifiedIndiaJobs:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,
  companyInventoryQualified:false,browserActivationVerified:false,currentClientProgrammeQualified:false,programmesExecuted:false,
  applicationEndpointFetched:false,applicationsSubmitted:false,
  qualificationHold:'Current public shell and its declared assets do not establish an employer-bound recruiting inventory. Client/browser activation, native role identity, criteria, country and company channels remain unqualified. No company zero or cleanup is authorized.'}
 let ready=false
 const read=async(key,phase)=>{const p=profile[key],r=await io.read(p.url);audit.rawDocuments.push({url:p.url,phase,kind:key,text:r.text,sha256:r.sha256});need(r.sha256===p.sha256,'current '+key+' publication changed');return r.text}
 try{
  const home=await read('homepage','opening'),d=document(home)
  need(d.nodes(n=>n.tag==='script'&&n.attrs.type==='module'&&n.attrs.src===profile.module.path).length===1,'current literal module declaration changed')
  need(d.nodes(n=>n.tag==='link'&&n.attrs.rel==='stylesheet'&&n.attrs.href===profile.stylesheet.path).length===1,'current literal stylesheet declaration changed')
  await read('module','opening');await read('stylesheet','opening');await read('homepage','closing')
  Object.assign(audit,io.stats());const jobs=[]
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.homepage.url,firstParty:false,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,verifiedAt:null,reason:audit.qualificationHold})
  io.check();ready=true;return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{softFailure:true,abortRetries:true,sourceScopeComplete:false,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,...io.stats()},configurable:true})}throw error
 }finally{io.close({checkCompletion:ready})}
}
