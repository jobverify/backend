import {isDeepStrictEqual as same} from 'node:util'
import {document,norm} from '../../scraper-support/shared/rmkNativePairHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {currentReader,CONFIGURED,LISTING,roleURL,fail} from './currentRead20261220.js'

const need=(value,message)=>{if(!value)throw fail(message)},one=(values,label)=>{need(values.length===1,'missing/ambiguous '+label);return values[0]},has=(n,c)=>(n.attrs.class??'').split(/\s+/).includes(c)
const title=d=>{const head=one(d.nodes(n=>n.tag==='head'),'document HEAD');return norm(one(head.children.filter(n=>typeof n!=='string'&&n.tag==='title'),'HEAD title').raw??'')}
function identity(d,url,expectedTitle){
 const titles=Array.isArray(expectedTitle)?expectedTitle:[expectedTitle]
 need(titles.some(expected=>title(d).replaceAll('–','-')===expected.replaceAll('–','-')),'publisher/title differs')
 need(one(d.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'canonical').attrs.href===url,'canonical differs')
 need(!d.nodes(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']??'')).length,'unreviewed base/refresh')
}
const date=(value,separator)=>{const parts=value.split(separator);need(parts.length===3,'native date malformed');const [day,month,year]=parts.map(Number),iso=String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');need(new Date(iso).toISOString().slice(0,10)===iso,'native date invalid');return iso}
export function parseIndex(html){
 const d=document(html);identity(d,LISTING,'Jobs at BEO Software – Current Openings');const list=one(d.nodes(n=>n.attrs.id==='job_list'),'current job_list'),ul=one(d.nodes(n=>n.tag==='ul'&&has(n,'search-results'),list),'native results'),rows=ul.children.filter(n=>typeof n!=='string'&&n.tag==='li'),seen=new Set()
 need(rows.length<=32,'finite listing role cap exceeded')
 const cards=rows.map(node=>{const heading=one(d.nodes(n=>n.tag==='p'&&has(n,'search-headding'),node),'native role heading'),texts=d.nodes(n=>n.tag==='p',node).map(d.text),location=one(texts.filter(t=>/^Location\s*:/.test(t)),'native location').replace(/^Location\s*:\s*/,''),posted=one(texts.filter(t=>/^Posted on /.test(t)),'native posted date').replace(/^Posted on /,''),link=one(d.nodes(n=>n.tag==='a'&&roleURL(n.attrs.href),node),'literal public role detail'),sourceUrl=link.attrs.href
  need(!seen.has(sourceUrl)&&d.text(heading)&&location,'duplicate/invalid native role');seen.add(sourceUrl)
  return{title:d.text(heading),location,city:location,postingDate:date(posted,'-'),sourceUrl,originalListingHTML:d.outer(node),originalLinkAttributes:{...link.attrs}}
 })
 const descriptions=d.nodes(n=>n.tag==='meta'&&n.attrs.name==='description').map(n=>n.attrs.content)
 return{cards,listingMetadata:{title:title(d),description:descriptions.length===1?descriptions[0]:null},originalJobListHTML:d.outer(list),paginationDeclarations:d.nodes(n=>n.tag==='a'&&(n.attrs.href??'').includes('?page=')).map(n=>({...n.attrs})),originalHTML:html}
}
const pathTo=(node,target,path=[])=>{if(node===target)return[...path,node];for(const child of node.children??[])if(typeof child!=='string'){const found=pathTo(child,target,[...path,node]);if(found)return found}return null}
export function parseDetail(html,card){
 const base={...card,country:null,countryInferred:false,sourceCountryConfirmed:false,sourceDetailComplete:false,criteriaComplete:false,held:true,originalDetailHTML:html,holdReasons:['role-country-not-explicit','external-runtime-and-visibility-unqualified','company-inventory-scope-unqualified']}
 try{
  const d=document(html);identity(d,card.sourceUrl,[card.title+' – Careers | BEO Software',card.title+' Job in '+card.location+' – Careers | BEO Software']);const main=one(d.nodes(n=>n.tag==='main'),'role main'),header=one(d.nodes(n=>has(n,'job-details-header'),main),'native role header');need(d.text(one(d.nodes(n=>n.tag==='h4',header),'role title'))===card.title,'listing/detail role title differs')
  const rawFields=d.nodes(n=>n.tag==='p',header).map(d.text),fields={};for(const text of rawFields){const match=/^([^:]+)\s*:\s*(.+)$/.exec(text);if(match){const key=match[1].trim();need(!Object.hasOwn(fields,key),'duplicate native field');fields[key]=match[2]}}
  need(/^BEO-\d+$/.test(fields['Job Code']??''),'native job code absent');need(fields.Location===card.location,'listing/detail native worksite differs');need(date(fields['Posted Date']??'','/')===card.postingDate,'listing/detail native date differs')
  const sections=d.nodes(n=>n.tag==='div'&&has(n,'job-details-content'),main);need(sections.length===2,'native complete criteria blocks differ')
  const criteriaBlocks=sections.map(node=>{const section=pathTo(main,node).filter(n=>n.tag==='section').at(-1);need(section,'native criteria section missing');const heading=one(d.nodes(n=>n.tag==='div'&&has(n,'section-header'),section),'criteria heading');return{heading:d.text(heading),originalHTML:d.outer(section),text:d.text(section)}})
  need(same(criteriaBlocks.map(b=>b.heading),['Responsibilities','Desired Candidate Profile']),'native criteria meaning differs');need(criteriaBlocks.every(b=>b.text.length>40),'native criteria content unavailable')
  return{...base,parsed:true,jobId:fields['Job Code'],requisitionId:fields['Job Code'],postingDate:card.postingDate,employmentType:fields['Employment Type']??null,workplaceType:fields['Work Mode']??null,experienceRequired:fields.Experience??null,rawFields,fields,criteriaBlocks,descriptionHTML:criteriaBlocks.map(b=>b.originalHTML).join('\n'),descriptionText:criteriaBlocks.map(b=>b.text).join('\n'),originalMainHTML:d.outer(main)}
 }catch(error){return{...base,parsed:false,jobId:null,requisitionId:null,criteriaBlocks:[],descriptionHTML:null,descriptionText:null,parseFailure:error.message,holdReasons:[...base.holdReasons,'detail-contract-unqualified']}}
}
const facts=roles=>roles.map(({sourceUrl,title,location,postingDate,parsed,jobId,fields,criteriaBlocks})=>({sourceUrl,title,location,postingDate,parsed,jobId,fields,criteriaBlocks})).sort((a,b)=>a.sourceUrl.localeCompare(b.sourceUrl))
export async function runCurrentObservations(options={}){
 const started=performance.now(),io=currentReader(options,started),observations=[]
 try{
  const value=typeof options.now==='function'?options.now():options.now,at=new Date(value??new Date()).toISOString();io.check()
  for(const phase of ['opening','closing']){
   const entry=await io.read(CONFIGURED);io.check();need(entry.status===301&&entry.declaredTarget===LISTING,'configured current redirect differs')
   const listing=await io.read(LISTING),index=parseIndex(listing.body);io.check();const roles=[]
   for(const card of index.cards){io.allow(card.sourceUrl);const detail=await io.read(card.sourceUrl);io.check();roles.push(parseDetail(detail.body,card));io.check()}
   observations.push({phase,listingURL:LISTING,listingMetadata:index.listingMetadata,originalListingHTML:listing.body,originalJobListHTML:index.originalJobListHTML,paginationDeclarations:index.paginationDeclarations,roles})
  }
  const observedCount=new Set(observations.flatMap(o=>o.roles.map(r=>r.sourceUrl))).size,jobs=[],audit={source:'beosoftware',observedAt:at,observations,openingClosingFactsMatch:same(facts(observations[0].roles),facts(observations[1].roles)),heldRoleCount:observedCount,qualifiedIndiaJobs:0,companyGlobalTotal:null,companyIndiaTotal:null,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,nativeProgramsExecuted:false,renderingQualified:false,applicationActivationVerified:false,applicationsSubmitted:false,originalResponses:structuredClone(io.receipts)}
  io.check();attachSourceObservationEvidence(jobs,{source:'beosoftware',recordKind:'vacancy-rows',observedRecordCount:observedCount,observedVacancyCount:observedCount,sourceScopeComplete:false,companyIndiaTotal:null,companyGlobalTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:LISTING,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:io.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:at,reason:'Current declared native role observations and original criteria retained; role-specific country, external runtime/visibility, whole-company inventory and cleanup remain unqualified'})
  io.check();return jobs
 }catch(error){io.caller?.throwIfAborted();if(error instanceof Error&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:{source:'beosoftware',observations,originalResponses:structuredClone(io.receipts),sourceScopeComplete:false,lifecycleCleanupAllowed:false},configurable:true});throw error}
 finally{try{io.close()}finally{io.caller?.throwIfAborted()}}
}
