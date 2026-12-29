import {isDeepStrictEqual as same} from 'node:util'
import {readNativeDocument,activeHead} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need} from './currentRead20261220.js'
const SOURCE='finopaymentsbank',CAREERS='https://www.fino.bank.in/company/careers'
const publisherTitles = new Set(['Careers at Fino Payments Bank', 'Careers at Fino Payments Bank | Culture & Values'])
const one=(nodes,label)=>{need(nodes.length===1,'one original '+label+' required');return nodes[0]}
const hasClass=(node,prefix)=>(node.attrs.class??'').split(/\s+/).some(value=>value.startsWith(prefix))

function listing(html,audit){
 const raw=readNativeDocument(html),visible=readVisibleNativeDocument(html,{strict:true}),head=activeHead(html)
 need(head.titles.length === 1 && publisherTitles.has(head.titles[0]), 'current employer careers title changed')
 need(one(raw.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical'),'canonical').attrs.href===CAREERS,'current configured canonical changed')
 one(visible.nodes(n=>n.tag==='h1'&&visible.text(n)==='We Empower Our People to Shape the Future of Digital Banking'),'visible employer heading')
 const carrier=one(raw.nodes(n=>n.tag==='script'&&n.attrs.id==='__NEXT_DATA__'),'native SSR data')
 need(carrier.attrs.type==='application/json'&&!carrier.inert&&!Object.hasOwn(carrier.attrs,'src')&&htmlDataCarrier(raw,carrier),'native SSR data carrier changed')
 let data;try{data=JSON.parse(carrier.raw)}catch{need(false,'native SSR data malformed')}
 audit.originalSSR.push(data)
 need(data.gssp===true&&data.isFallback===false&&same(data.query,{slug:['company','careers']}),'native SSR is not the unfiltered configured page')
 const p=data.props?.pageProps,post=p?.post
 need(p?.publisher?.name==='Fino'&&p.publisher.actual_domain==='www.fino.bank.in'&&post?.absolute_url===CAREERS&&post.url==='/company/careers','native employer/current page identity changed')
 const layouts=post.custom_entity?.layout
 need(Array.isArray(layouts)&&layouts.length<=100,'native layout missing or excessive')
 const hub=one(layouts.filter(l=>l.schema_slug==='career-hub'),'native career hub')
 need(Array.isArray(hub.dynamic_fields)&&hub.dynamic_fields.length===1,'ambiguous career hub fields')
 const categories=hub.dynamic_fields[0]?.career?.dynamic_fields
 need(Array.isArray(categories)&&categories.length>0&&categories.length<=100,'unread career category inventory')
 audit.rawVacancyRecords=categories.map(c=>({category:c.category,jobs:c.jobs}))
 need(categories.every(c=>typeof c.category==='string'&&c.category.trim()&&Array.isArray(c.jobs)&&c.jobs.length<=1000),'missing or malformed category jobs')
 need(categories.every(c=>Object.keys(c).every(key=>['category','banner_title','banner_description','banner_image','jobs'].includes(key))),'unreviewed category count/filter/pagination contract')
 need(new Set(categories.map(c=>c.category.trim())).size===categories.length,'duplicate native career category')
 need(categories.every(c=>c.jobs.length===0),'native current vacancies require complete individual role qualification')
 // The complete authored CareerHub consumes all category.jobs from this SSR
 // model, applies only local query/location/department filters, and maps the
 // resulting full array. Each category switch resets those local filters.
 // Its observed three arrays are empty; there is no page size, listing read or
 // paginator in that component. Its application modal is never visited here.
 const rendered=one(visible.nodes(n=>n.tag==='section'&&hasClass(n,'careerHubSection_careerHubSection')),'visible career hub')
 need(visible.text(rendered).includes('Open Roles')&&visible.text(rendered).includes('No Roles Found'),'visible native zero state changed')
 const zero=one(visible.nodes(n=>hasClass(n,'careerHubSection_noRoles')),'visible zero status')
 need(visible.text(zero)==='No Roles Found','visible native zero status conflicts')
 need(raw.nodes(n=>hasClass(n,'careerHubSection_noRoles')).length===1,'additional zero carrier changed')
 qualifyNativeVacancyMarkup(visible,rendered);need(!raw.nodes(n=>hasClass(n,'careerHubSection_jobCard')||hasClass(n,'careerHubSection_jobsList')).length,'native vacancy cards conflict with zero')
 need(!visible.nodes(n=>n.tag==='a'&&n.attrs.href).some(n=>/\bapply\s+now\b/i.test(visible.text(n))),'visible role application contradicts native zero')
 qualifyStructuredData(raw)
 return {title:head.titles[0],canonical:CAREERS,query:data.query,categories:categories.map(c=>({category:c.category,jobs:c.jobs})),empty:'No Roles Found'}
}

export async function runCurrentConfiguredListing(captured,entry){
 const io=createCurrentReader(captured,[[CAREERS,'html']],{entry,maxReads:2}),audit={source:SOURCE,configuredSurface:CAREERS,rawNativeDocuments:[],originalSSR:[],models:[],rawVacancyRecords:null,companyGlobalTotal:null,companyIndiaTotal:null,companyInventoryQualified:false,closingIdentityMatched:false,programmesExecuted:false,formsSubmitted:false}
 let ready=false
 try{
  for(const phase of['opening','closing']){const page=await io.read(CAREERS);audit.rawNativeDocuments.push({phase,url:CAREERS,...page});audit.models.push(listing(page.text,audit));io.check()}
  need(same(audit.models[0],audit.models[1]),'closing configured category inventory changed')
  const at=new Date().toISOString(),jobs=[]
  Object.assign(audit,{closingIdentityMatched:true,configuredListingComplete:true,configuredReportedTotal:0,sourceScopeComplete:true,sourceListingComplete:true,lifecycleCleanupAllowed:true,verifiedAt:at,transport:io.stats()})
  attachInventoryEvidence(jobs,{status:'verified-empty',surface:CAREERS,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,pagesFetched:2,reportedTotal:0,indiaFacetCount:0,verifiedAt:at,reason:'All explicit unfiltered configured SSR career-category jobs arrays are empty and reconcile with authored visible zero and closing. Configured board only; company totals unknown.'})
  attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:0,observedVacancyCount:0,sourceScopeComplete:true,companyGlobalTotal:null,companyIndiaTotal:null})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true});io.check();ready=true;return jobs
 }catch(error){captured.signal?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error)){Object.assign(error,{source:SOURCE,abortRetries:true,lifecycleCleanupAllowed:false});Object.defineProperty(error,'nativeCollectionEvidence',{value:{...audit,transport:io.stats()},configurable:true})}throw error}
 finally{io.close({checkCompletion:ready})}
}

function qualifyStructuredData(doc){
 const pending=[]
 for(const n of doc.nodes(n=>n.tag==='script'&&(n.attrs.type??'').split(';')[0].trim().toLowerCase()==='application/ld+json')){need(!Object.hasOwn(n.attrs,'src'),'unread linked vacancy data');let value;try{value=JSON.parse(n.raw)}catch{need(false,'malformed native structured data')}need(value&&typeof value==='object','unqualified structured data');pending.push([value,0])}
 let seen=0
 while(pending.length){const[v,depth]=pending.pop();need(++seen<=10000&&depth<=64,'unbounded native structured data');if(v===null||typeof v!=='object')continue
  if(Object.hasOwn(v,'@context')){const contexts=Array.isArray(v['@context'])?v['@context']:[v['@context']];need(contexts.every(c=>typeof c==='string'&&/^https?:\/\/schema\.org\/?$/i.test(c)),'unread structured data context')}
  if(Object.hasOwn(v,'@type')){const types=Array.isArray(v['@type'])?v['@type']:[v['@type']];need(types.every(t=>typeof t==='string')&&!types.some(t=>/^(?:(?:https?:\/\/schema\.org\/)|schema:)?JobPosting$/i.test(t)),'conflicting structured vacancy')}
  for(const child of Object.values(v))pending.push([child,depth+1])
 }
}

function htmlDataCarrier(doc,wanted){
 let direct=false
 const walk=(node,path)=>{if(typeof node==='string')return;if(node===wanted)direct=same(path,['root','html','body']);for(const child of node.children)walk(child,[...path,node.tag])}
 walk(one(doc.nodes(n=>n.tag==='root'),'HTML document'),[]);return direct
}

function qualifyNativeVacancyMarkup(doc,hub){
 const within=new Map(),walk=(node,vocab)=>{if(typeof node==='string')return;const current=node.attrs.vocab??vocab;within.set(node,current);for(const child of node.children)walk(child,current)}
 walk(hub)
 const jobType=(value,vocab)=>String(value??'').split(/\s+/).some(type=>/^(?:https?:\/\/schema\.org\/|schema:)JobPosting$/i.test(type)||type==='JobPosting'&&/^https?:\/\/schema\.org\/?$/i.test(vocab??''))
 need(!doc.nodes(n=>within.has(n)&&(Object.hasOwn(n.attrs,'itemscope')&&jobType(n.attrs.itemtype)||jobType(n.attrs.typeof,within.get(n)))).length,'conflicting active native vacancy markup inside career hub')
}
