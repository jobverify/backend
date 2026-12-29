import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {firstPartyFailure} from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import {beginCurrentDeadline,createCurrentReader,need} from './currentRead20261219.js'
import profile from './currentProfile20261219.json' with {type:'json'}
export {beginCurrentDeadline} from './currentRead20261219.js'

const reviewedCorporateDigests = new Set([
  profile.documents[0].sha256,
  '822143ac6821425e2cae254ecd1dbb60c7ac3aebc5e0eda4c262c4a4762b95f6',
  'ea102bffcea1b849fa02aaaba15914851ba71fbb5590671df7c359a40519146c',
])

const reviewedNativeAccessIndicator = '0504dd77101d94d01bfabed24e8f0791742f54a36a1cbb1a364be232e2fa01c4'

function inspectPrefix(text,index){
 const doc=index<2?readNativeDocument(text):null
 if(index===0){
  need(isDeepStrictEqual(activeHead(text),profile.corporate.head),'current corporate head changed')
  need(isDeepStrictEqual(doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical').map(n=>n.attrs),profile.corporate.canonical),'current corporate canonical changed')
  need(isDeepStrictEqual(doc.nodes(n=>n.tag==='a'&&n.attrs.href===profile.documents[1].url).map(n=>({attrs:n.attrs,text:doc.text(n)})),profile.corporate.handoffs),'current literal Darwinbox handoff changed')
 }else if(index===1){
  need(isDeepStrictEqual(doc.nodes(n=>n.tag==='base').map(n=>n.attrs),profile.native.base),'native document base changed')
  need(isDeepStrictEqual(doc.nodes(n=>n.tag==='script'&&n.attrs.src).map(n=>n.attrs),profile.native.scripts),'native executable declarations changed')
 }else{
  const ast=parse(text,{ecmaVersion:'latest',sourceType:'module'}),ids=new Set(profile.factories.map(p=>p.id)),factories=[]
  const walk=n=>{if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(walk);return}if(n.type==='Property'&&ids.has(n.key.value)&&n.value.type==='FunctionExpression')factories.push({id:n.key.value,source:text.slice(n.value.start,n.value.end)});for(const[k,v]of Object.entries(n))if(!['start','end','type'].includes(k))walk(v)}
  walk(ast);need(isDeepStrictEqual(factories,profile.factories),'complete public configuration read factories changed')
 }
}

// This reader establishes a bounded public prefix and reports the real native
// denial. It deliberately has no unproved listing, role, or empty-board parser.
export async function runCurrentKale(options={},entry=beginCurrentDeadline()){
 const io=createCurrentReader(options,[...profile.documents.map(p=>[p.url,p.kind]),[profile.configurationURL,'html']],{maxReads:4,entry})
 const audit={source:'kalelogistics',recordKind:'vacancy-rows',originals:[],configurationURL:profile.configurationURL,sourceScopeComplete:false,listingComplete:false,publicInventoryComplete:false,lifecycleCleanupAllowed:false,companyGlobalTotal:null,companyIndiaTotal:null,observedRecordCount:null,observedVacancyCount:null,qualifiedIndiaRecords:0,publisherProgramsExecuted:false,wholeBrowserProgrammeDependencyQualified:false,productionWrites:false,holds:profile.holds}
 try{
  for (const [index, p] of profile.documents.entries()) {
   const original = await io.read(p.url)
   if (index === 1 && original.sha256 === reviewedNativeAccessIndicator) {
    io.check()
    audit.originals.push({ url: p.url, kind: p.kind, sha256: original.sha256, status: original.status, accessChallenge: true })
    throw firstPartyFailure('kalelogistics', 'public board returned an access-challenge script', {
     status: original.status, httpStatus: original.status, requestedUrl: p.url, responseUrl: p.url,
     failureKind: 'blocked_or_access_denied', accessChallenge: true, upstreamOutage: true, sourceScopeComplete: false,
    })
   }
   audit.originals.push({ url: p.url, kind: p.kind, body: original.text, sha256: original.sha256 })
   const reviewed = index === 0 ? reviewedCorporateDigests.has(original.sha256) : original.sha256 === p.sha256
   need(reviewed, 'complete original current prefix changed: ' + p.url)
   inspectPrefix(original.text,index)
   io.check()
  }
  await io.read(profile.configurationURL)
  need(false,'public configuration unexpectedly available; listing/country/criteria contract remains unqualified')
 }catch(error){
  if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,acquisition:io.stats()},configurable:true})
  throw error
 }finally{io.close()}
}
