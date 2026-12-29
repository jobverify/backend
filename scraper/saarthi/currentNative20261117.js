import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261117.js'
const SOURCE='saarthi',ABOUT='https://joinsaarthi.com/about',HOME='https://joinsaarthi.com/',AMBASSADOR='https://joinsaarthi.com/ambassador'
const profiles = ['./reviewedCurrent20261117.json', './reviewedCurrent20261229.json'].map(file => JSON.parse(readFileSync(new URL(file, import.meta.url))))
const holds=['third-party-marketplace-records-are-not-Saarthi-employment-records','campus-referral-commission-programme-is-not-identified-vacancy-inventory','Amaxa-mailto-role-country-legal-employer-full-criteria-and-company-scope-unqualified','shared-programme-rendering-dependency-closure-not-certified']
export async function runCurrentSaarthi(options={}){
 const assets = profiles.flatMap(profile => profile.programmes.map(programme => [programme.url, 'js']))
 const io=createCurrentReader(options,[...[ABOUT,HOME,AMBASSADOR].map(u=>[u,'html']),...assets],{maxReads:12})
 try{
  const acquire=async(expectedProfile)=>{
   const originals=[],models=[]
   let body,build,profile=expectedProfile
   for (const [index,url] of [ABOUT,HOME,AMBASSADOR].entries()) {
    const page=await io.read(url),doc=readNativeDocument(page.text)
    const scripts=doc.nodes(n=>n.tag==='script'&&n.attrs.src).map(n=>n.attrs)
    profile ??= profiles.find(candidate => isDeepStrictEqual(scripts,candidate.pages[index].scriptDeclarations))
    need(profile, 'complete current declared page programme cohort changed')
    const expected=profile.pages[index]
    need(isDeepStrictEqual(activeHead(page.text).titles,expected.titles)&&!doc.nodes(n=>n.tag==='base').length,'current marketplace/programme publisher identity changed')
    need(isDeepStrictEqual(scripts,expected.scriptDeclarations),'complete current declared page programme cohort changed')
    const native=doc.nodes(n=>n.tag==='script'&&n.attrs.id==='__NEXT_DATA__'&&n.attrs.type==='application/json')
    need(native.length===1,'unique native current hydration model missing')
    const dto=JSON.parse(native[0].raw)
    need(dto.page===expected.nativePage&&typeof dto.buildId==='string'&&dto.props?.pageProps&&typeof dto.props.pageProps==='object'&&!dto.isFallback,'current whole native hydration identity changed')
    build ??= profile.buildId ?? dto.buildId
    need(dto.buildId===build,'native publisher build changed across current cohort')
    need(doc.nodes(n=>n.tag==='a'&&n.attrs.href==='/ambassador').length>0&&doc.nodes(n=>n.tag==='a'&&n.attrs.href==='/').length>0,'current own programme/home declarations changed')
    originals.push({url,body:page.text})
    models.push({url,dto})
    if(url===AMBASSADOR){const nodes=doc.nodes(n=>n.tag==='body');need(nodes.length===1,'unique programme body missing');body={doc,node:nodes[0]}}
   }
   const programmes=[];for(const p of profile.programmes){const raw=await io.read(p.url);need(raw.sha256===p.sha256,'complete reviewed current page programme changed');programmes.push({url:p.url,body:raw.text})}
   const {doc,node}=body,links=doc.nodes(n=>n.tag==='a'&&doc.text(n)==='Become a Campus Ambassador',node);need(links.length===2&&links.every(n=>n.attrs.href==='mailto:info@amaxatech.com?subject=Campus Ambassador Application'),'current programme application declaration changed');const heading=doc.nodes(n=>/^h[1-6]$/.test(n.tag)&&doc.text(n)==='Become a Saarthi Campus Ambassador',node);need(heading.length===1,'unique authored campus programme changed');const record={nativeId:null,jobId:null,requisitionId:null,recordKind:'hiring-signal',title:doc.text(heading[0]),sourceUrl:AMBASSADOR,applyUrl:links[0].attrs.href,country:null,city:null,postingDate:null,sourceDescription:doc.text(node),sourceDetailComplete:false,sourceEmployerQualified:false,sourceApplicationQualified:false,originalModel:structuredClone(node)}
   return{profile,originals,models,programmes,record}
  }
  const opening=await acquire(),closing=await acquire(opening.profile);need(isDeepStrictEqual(opening.record,closing.record)&&isDeepStrictEqual(opening.programmes,closing.programmes),'whole current campus programme/application closing changed');io.check();const equal=isDeepStrictEqual(opening,closing),currentHolds=[...holds,...(equal?[]:['whole-raw-marketplace-publisher-opening-closing-unequal-no-fields-excluded'])],counts={source:SOURCE,recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null}
  const jobs=attachInventoryEvidence([],{status:'discovery-only',surface:AMBASSADOR,firstParty:true,listingComplete:false,pagesFetched:io.stats().requests,reportedTotal:null,indiaFacetCount:null,lifecycleCleanupAllowed:false,verifiedAt:new Date().toISOString(),reason:currentHolds.join('; ')});attachSourceObservationEvidence(jobs,counts);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:{...counts,lifecycleCleanupAllowed:false,fullNativeClosingEqual:equal,fullNativeProgrammeClosingEqual:true,reviewedPublisherBuild:opening.models[0].dto.buildId,records:[opening.record],originalModels:{opening,closing},holds:currentHolds,acquisition:io.stats()},configurable:true});io.check();return jobs
 }catch(error){options.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{source:SOURCE,sourceScopeComplete:false,lifecycleCleanupAllowed:false,failedAcquisition:true,acquisition:io.stats()},configurable:true});options.signal?.throwIfAborted();if(!Number.isInteger(error?.status)&&!Number.isInteger(error?.httpStatus))io.check();throw error}finally{io.close()}
}
