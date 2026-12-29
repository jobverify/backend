import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {authoredNativeLines} from '../../scraper-support/native-sources/firstPartyNativeHtml.js'
import {nativeCountryName,nativeDate} from '../../scraper-support/shared/nativeJobPosting.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {readCurrentModels} from './currentModels20261120.js'
import {createCurrentReader} from './currentTransport20261120.js'
import {countryMentions,readAuthoredRoleStatements,readNativePublicationCarriers} from './currentAuthoredStatements20261120.js'

const HOME='https://careers.dxc.com/',SEARCH=HOME+'job-search-results/',API='https://jobsapi-internal.m-cloud.io/api/',COMPANY='DXC Technology',SOURCE='dxc'
const CLIENTS=new Map([
 ['/wp-content/plugins/cws/js/cws.js','883693179f4dc74da4baf5f0e2609eed9d3da6f007774cd17d6aae941bb984ef'],
 ['/wp-content/plugins/cws/js/cws.jobs.js','7ec3673d074ac665ccc04ac18b12481600a5165d5eb3ebaea8c8e66e3bd37b9e'],
])
const currentJobsClient = {
 url: HOME + 'wp-content/plugins/cws/js/cws.jobs.js?ver=4.5.4-319',
 sha256: '91573d995bc2f00d04f8c894400e6d51b763b8386fde2db0688d374fad083a98',
}
const failure=message=>Object.assign(Error('DXC current CWS publication: '+message),{softFailure:true,abortRetries:true,failureKind:'parser_or_contract_error',lifecycleCleanupAllowed:false})
const need=(ok,message)=>{if(!ok)throw failure(message)},one=(values,label)=>{need(values.length===1,'Missing/ambiguous '+label);return values[0]},norm=value=>String(value??'').replace(/\s+/g,' ').trim()
const plain=html=>{const d=readNativeDocument(html);return authoredNativeLines(d.nodes(n=>n.tag==='root')[0]).map(norm).filter(Boolean)}
function publisher(html,url){
 const page=readCurrentModels(html),c=page.models._XC_CONFIG,o=page.models.cws_opts
 need(page.canonical===url&&c?.org==='dxc'&&c.org_name===COMPANY&&c.env==='prod'&&o?.org==='2492'&&o.smartPost_org==='2492'&&o.job_detail_path==='/job'&&o.api===API,'Current employer/account/search authority changed')
 return page
}
export function readCwsHome(html){
 const page=publisher(html,HOME),d=page.dom
 need(d.nodes(n=>n.tag==='a'&&n.attrs.href&&new URL(n.attrs.href,HOME).href===SEARCH).length>0,'Current active Search Jobs handoff absent')
 return SEARCH
}
const member=node=>node?.type==='Identifier'?node.name:node?.type==='MemberExpression'&&!node.computed?member(node.object)+'.'+node.property.name:null
const literal=node=>{
 if(node?.type==='Literal'&&!node.regex&&typeof node.value!=='bigint')return node.value
 if(node?.type==='ArrayExpression')return node.elements.map(literal)
 if(node?.type==='ObjectExpression'){
  const result={}
  for(const p of node.properties){need(p.type==='Property'&&!p.computed&&!p.method&&!p.shorthand&&p.kind==='init','Nonliteral current search option');const key=p.key.name??p.key.value;need(typeof key==='string'&&!['__proto__','constructor','prototype'].includes(key)&&!Object.hasOwn(result,key),'Ambiguous current search option');result[key]=literal(p.value)}
  return result
 }
 throw failure('Nonliteral current search option')
}
export function readCwsContract(html){
 const page=publisher(html,SEARCH),d=page.dom,calls=[]
 for(const script of d.nodes(n=>n.tag==='script'&&!n.attrs.src&&['','text/javascript','application/javascript','module'].includes(n.attrs.type??''))){
  const tree=parse(script.raw,{ecmaVersion:'latest',sourceType:script.attrs.type==='module'?'module':'script'}),queue=[tree]
  while(queue.length){const node=queue.pop();if(!node||typeof node!=='object')continue
   if(node.type==='CallExpression'&&['CWS.jobs.set_api','CWS.jobs.set_options','CWS.jobs.sortby','CWS.add_filter'].includes(member(node.callee))){
    const name=member(node.callee)
    if(name==='CWS.add_filter'){need(!['search_criteria','search_url'].includes(node.arguments[0]?.value),'Unreviewed search query hook');continue}
    calls.push({name,args:node.arguments.map(literal)})
   }
   if(node.type==='Literal')continue
   for(const value of Object.values(node))if(Array.isArray(value))queue.push(...value);else if(value&&typeof value==='object')queue.push(value)
  }
 }
 const apis=calls.filter(c=>c.name==='CWS.jobs.set_api'),opts=calls.filter(c=>c.name==='CWS.jobs.set_options').map(c=>c.args[0]),sort=calls.filter(c=>c.name==='CWS.jobs.sortby')
 need(apis.length>0&&apis.every(c=>c.args.length===1&&typeof c.args[0]==='string'&&c.args[0].trim()===API),'Current explicit search API differs')
 const identity=one(opts.filter(o=>Object.hasOwn(o,'filters')),'native public board filter')
 need(identity.org_id==='2492'&&identity.jobdetail_path==='/job'&&identity.use_boolean_search===true&&identity.disable_fuzzy===true&&identity.dynamic_criteria===true&&identity.inc_facetcount===false&&identity.node===''&&identity.boost===''&&isDeepStrictEqual(identity.filters,['is_internal:DXCJobs']),'Current public query scope changed')
 need(opts.some(o=>o.limit===10)&&opts.every(o=>(o.org_id==null||o.org_id==='2492')&&(o.limit==null||o.limit===10)&&(o.filter_od==null||o.filter_od==='')&&(o.sortfield==null||o.sortfield==='open_date')&&(o.sortorder==null||o.sortorder==='descending'))&&sort.length>0&&sort.every(c=>isDeepStrictEqual(c.args,['open_date','descending'])),'Current page size/sort/filter changed')
 const selects=d.nodes(n=>n.tag==='select'&&n.attrs['data-facet']),facets=selects.map(n=>n.attrs['data-facet'])
 need(isDeepStrictEqual(facets,['compliment','store_id','primary_city','primary_category','employment_type']),'Current native facet contract changed')
 const country=selects[0],india=d.nodes(n=>n.tag==='option'&&n.attrs.value==='India',country)
 need(country.attrs.name==='compliment'&&country.attrs['data-param']==='facet'&&india.length===1&&d.text(india[0])==='India','Current native India country selection absent')
 need(!selects.some(s=>d.nodes(n=>n.tag==='option'&&Object.hasOwn(n.attrs,'selected')&&n.attrs.value,s).length),'Unexpected selected query restriction')
 const clients=[...CLIENTS.keys()].map(path=>one(d.nodes(n=>n.tag==='script'&&n.attrs.src).map(n=>new URL(n.attrs.src,SEARCH)).filter(u=>u.origin===new URL(HOME).origin&&u.pathname===path&&!u.username&&!u.password&&!u.hash),'current loaded CWS client '+path).href)
 return {api:API,organization:'2492',filters:['is_internal:DXCJobs'],country:'India',facets,limit:10,sortfield:'open_date',sortorder:'descending',clients}
}
export function cwsQuery(contract,offset=1,india=true){
 need(Number.isSafeInteger(offset)&&offset>=1&&(offset-1)%10===0,'Invalid current native offset')
 const url=new URL('job',contract.api)
 if(india)for(const value of['compliment:India',...contract.filters])url.searchParams.append('facet[]',value)
 for(const[key,value]of Object.entries({sortfield:contract.sortfield,sortorder:contract.sortorder,Limit:String(contract.limit),Organization:contract.organization,offset:String(offset),fuzzy:'false',useBooleanKeywordSearch:'true'}))url.searchParams.append(key,value)
 for(const facet of contract.facets)url.searchParams.append('facetlist[]',facet)
 url.searchParams.append('callback','CWS.jobs.jobCallback')
 if(!india)for(const value of contract.filters)url.searchParams.append('facet[]',value)
 return url.href
}
export function readCwsPage(text,{india=false,offset=1}={}){
 const match=text.match(/^\s*CWS\.jobs\.jobCallback\((.*)\);?\s*$/s);need(match,'Unexpected JSONP callback; script execution is not permitted')
 let m;try{m=JSON.parse(match[1])}catch{throw failure('Malformed JSONP data')}
 need(Number.isSafeInteger(m.totalHits)&&m.totalHits>=0&&m.totalHits<=100000&&Array.isArray(m.queryResult)&&m.queryResult.length===Math.min(10,Math.max(0,m.totalHits-offset+1)),'Native total/page length differs')
 const facet=m.aggregations?.compliment
 need(facet&&facet.doc_count_error_upper_bound===0&&facet.sum_other_doc_count===0&&Array.isArray(facet.buckets)&&facet.buckets.every(b=>typeof b.key==='string'&&Number.isSafeInteger(b.doc_count)&&b.doc_count>=0)&&new Set(facet.buckets.map(b=>b.key)).size===facet.buckets.length,'Country facet is incomplete/ambiguous')
 const indiaCount=facet.buckets.find(b=>b.key==='India')?.doc_count??0
 need(facet.buckets.reduce((n,b)=>n+b.doc_count,0)===m.totalHits,'Country facet does not reconcile with global total')
 // Global country totals can authorize an India zero. Cross-check the actual
 // global rows too; India row contradictions are isolated by readCwsRole so
 // one bad vacancy does not discard the other independently qualified jobs.
 if(!india)need(m.queryResult.every(r=>r?.company_name===COMPANY&&r.scout_orgid===2492&&r.ats_portalid==='DXC-Workday-External'&&facet.buckets.some(b=>b.key===r.compliment&&b.doc_count>0)&&(nativeCountryName(r.primary_country)!=='India'||r.compliment==='India')),'Native page country/employer contradicts advertised facet inventory')
 if(india)need(indiaCount===m.totalHits&&facet.buckets.every(b=>b.key==='India'),'India query returned other countries')
 return {...m,indiaCount}
}
function date(raw,label,at,deadline=false){
 need(typeof raw==='string'&&raw.trim(),'Missing native '+label+' date');const parsed=nativeDate(raw,{required:true}),milliseconds=Date.parse(parsed.iso),exact=raw.includes('T')
 need(Number.isFinite(milliseconds)&&(deadline?milliseconds+(exact?0:86399999)>=Date.parse(at):milliseconds<=Date.parse(at)),'Expired/future native '+label+' date')
 return{raw,milliseconds,calendar:raw.slice(0,10),precision:exact?'authored-qualified-instant':'day'}
}
export function readCwsRole(r,at){
 need(r&&typeof r==='object'&&Number.isSafeInteger(r.id)&&r.id>0&&typeof r.ref==='string'&&/^\d+$/.test(r.ref)&&r.clientid===r.ref&&typeof r.title==='string'&&norm(r.title),'Native vacancy identity absent')
 need(r.company_name===COMPANY&&r.scout_orgid===2492&&r.ats_portalid==='DXC-Workday-External'&&r.language==='en'&&r.is_internal==='DXCJobs','Native vacancy employer/account/public site differs')
 need(r.entity_status==='Open'&&(r.req_status==null||/^(?:Open|Active|Approved|Published)$/.test(r.req_status)),'Native vacancy is not Open')
 for(const[key,wanted]of[['publish_to_cws',true],['is_posted',true],['hidden',false]])need([wanted,String(wanted),wanted?1:0,wanted?'1':'0'].includes(r[key]),'Native publication flag differs: '+key)
 for(const key of['isTest','isDummy','testJob','dummyJob'])if(r[key]!=null)need([false,'false',0,'0'].includes(r[key]),'Native test/dummy role')
 if(typeof r.test==='boolean')need(r.test===false,'Native typed test role')
 const source=new URL(r.url),apply=new URL(r.seo_url)
 need(source.origin===new URL(HOME).origin&&!source.username&&!source.password&&!source.search&&!source.hash&&new RegExp('^/job/'+r.id+'/[^/]+/$').test(source.pathname),'Native own job URL identity differs')
 need(apply.origin==='https://dxctechnology.wd1.myworkdayjobs.com'&&!apply.username&&!apply.password&&!apply.search&&!apply.hash&&new RegExp('^/DXCJobs/job/[^/]+/[^/]+_'+r.ref+'(?:-\\d+)?/apply$').test(apply.pathname),'Native same-reference application differs')
 for(const key of['applyUrl','applyURL','apply_url','applicationUrl','applicationURL','application_url','jobApplicationUrl'])if(r[key]!=null)need(r[key]===apply.href,'Native application alias contradicts this role')
 need(nativeCountryName(r.primary_country)==='India'&&nativeCountryName(r.compliment)==='India'&&typeof r.primary_city==='string'&&norm(r.primary_city)&&Array.isArray(r.addtnl_locations)&&r.addtnl_locations.length<=32,'Explicit native India workplace absent')
 const primary={country:'India',city:r.primary_city,state:r.primary_state??null,stateAbbr:r.primary_state??null},places=[primary]
 for(const value of[r.primary_city,r.primary_state,r.primary_address,r.primary_location,r.compliment].filter(v=>v!=null&&v!==''))if(typeof value==='string')need(countryMentions(value,{countries:['India'],originalPlaces:[primary]}).every(c=>c==='India'),'Native workplace contradicts India')
 for(const p of r.addtnl_locations){const country=nativeCountryName(p?.country??p?.primary_country);need(country,'Additional native workplace country absent');const place={country,city:p.city??p.primary_city??null,state:p.state??p.primary_state??null};for(const value of[p.city,p.state,p.address,p.name,p.description].filter(v=>typeof v==='string'&&v))need(countryMentions(value,{countries:[country],originalPlaces:[place]}).every(c=>c===country),'Additional native workplace contradicts country');places.push(place)}
 const geo={countries:[...new Set(places.map(p=>p.country))],originalPlaces:places},d=readNativeDocument(''),options={failure,employerNames:[COMPANY],validateDate:date,observedAt:at},carriers=readNativePublicationCarriers(r,{},d,[],options),authored=readAuthoredRoleStatements({native:r},{...options,geography:geo})
 need(typeof r.description==='string','Native full description absent')
 const lines=plain(r.description),criteria=lines.join('\n').split(/At DXC Technology, we believe|Recruitment fraud is a scheme/i)[0].replace(/^Job Description:\s*/i,'').trim()
 const complete=criteria.length>=120&&!/^(?:coming soon|description unavailable|no description|to be confirmed)\b/i.test(criteria)&&!/(?:\.\.\.|…)\s*$/.test(criteria)
 const publications=[{field:'open_date',...date(r.open_date,'publication',at)},...carriers.publications,...authored.publications].toSorted((a,b)=>a.milliseconds-b.milliseconds),deadlines=[...(r.close_date?[{field:'close_date',...date(r.close_date,'deadline',at,true)}]:[]),...carriers.deadlines,...authored.deadlines].toSorted((a,b)=>a.milliseconds-b.milliseconds)
 return{source:SOURCE,company:COMPANY,jobId:SOURCE+'-'+r.id,nativePublicJobId:String(r.id),nativeAdvertisedJobReference:r.ref,title:r.title,sourceUrl:source.href,applyUrl:apply.href,link:apply.href,country:'India',city:primary.city,state:primary.state,location:[primary.city,primary.state,'India'].filter(Boolean).join(', '),nativeEmployerDisplayName:COMPANY,sourceNativeRecord:r,sourceNativeGeography:geo,sourceNativePublicationCarriers:carriers.records,sourceNativeAuthoredStatements:authored.statements,sourceNativePublicationDates:publications,sourceNativeExpiryDates:deadlines,postingDate:publications[0]?.calendar??null,closingDate:deadlines[0]?.calendar??null,jobDescription:r.description,sourceDescription:r.description,sourceDetailComplete:complete,sourceDetailStatus:complete?'full':'partial',sourceMissingCriteria:complete?[]:[{kind:'description',reason:'current-native-description-has-insufficient-vacancy-specific-criteria'}],scrapedAt:at}
}
export async function runCurrentCws(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchJson&&!options.fetchPage,'Original HTTP Response metadata required')
 const at=(typeof options.now==='function'?options.now():options.now)??new Date().toISOString(),cap=options.maxJobs??1000,maxPages=options.maxPages??40
 need(Number.isFinite(Date.parse(at))&&Number.isSafeInteger(cap)&&cap>=0&&cap<=1000&&Number.isSafeInteger(maxPages)&&maxPages>=0&&maxPages<=1000,'Invalid current clock/bounds')
 const audit={source:SOURCE,observedAt:at,originalResponses:[],heldNativeRoles:[],duplicateIndiaRecords:[],companyGlobalTotal:null,companyIndiaTotal:null,uniqueIndiaRecords:0,sourceScopeComplete:false,lifecycleCleanupAllowed:false}
 const finish=(jobs,complete,reason)=>{
  Object.assign(audit,{sourceScopeComplete:complete,lifecycleCleanupAllowed:complete,fullCriteriaIndiaJobs:jobs.filter(j=>j.sourceDetailComplete).length})
  for(const job of jobs)Object.assign(job,{sourceScopeComplete:complete,sourceListingComplete:complete,lifecycleCleanupAllowed:complete})
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachSourceObservationEvidence(jobs,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:audit.uniqueIndiaRecords,observedVacancyCount:audit.uniqueIndiaRecords,sourceScopeComplete:complete,companyIndiaTotal:audit.companyIndiaTotal,companyGlobalTotal:audit.companyGlobalTotal})
  return attachInventoryEvidence(jobs,{status:complete?(jobs.length?'complete-inventory':'verified-empty'):'coverage-gap',surface:SEARCH,firstParty:true,listingComplete:complete,lifecycleCleanupAllowed:complete,reportedTotal:complete&&jobs.length===0?0:audit.companyGlobalTotal,indiaFacetCount:audit.companyIndiaTotal,pagesFetched:audit.requests??0,verifiedAt:at,reason})
 }
 if(!cap||!maxPages)return finish([],false,'caller-zero-cap;current-inventory-not-read')
 const io=createCurrentReader(SOURCE,[HOME],options),read=async(url,mime='html')=>{io.allow(url);const p=await io.read(url,mime);audit.originalResponses.push({requestedUrl:url,...p.receipt,originalBody:p.body});return p.body}
 try{
  readCwsHome(await read(HOME));const contract=readCwsContract(await read(SEARCH));audit.currentContract=contract
  for (const url of contract.clients) {
   const body = await read(url, 'javascript')
   const digest = createHash('sha256').update(body).digest('hex')
   const historical = digest === CLIENTS.get(new URL(url).pathname)
   const reviewedCurrent = url === currentJobsClient.url && digest === currentJobsClient.sha256
   need(historical || reviewedCurrent, 'Loaded native CWS query client changed; review required')
  }
  const global=readCwsPage(await read(cwsQuery(contract,1,false),'json'));audit.companyGlobalTotal=global.totalHits;audit.companyIndiaTotal=global.indiaCount
  const pageCount=Math.max(1,Math.ceil(global.indiaCount/10)),count=Math.min(pageCount,maxPages,40),opening=[],closing=[]
  for(let i=0;i<count;i++){const offset=i*10+1,p=readCwsPage(await read(cwsQuery(contract,offset),'json'),{india:true,offset});need(p.totalHits===global.indiaCount,'Opening India count changed');opening.push(p)}
  for(let i=0;i<count;i++){const offset=i*10+1,p=readCwsPage(await read(cwsQuery(contract,offset),'json'),{india:true,offset});need(p.totalHits===global.indiaCount,'Closing India count changed');closing.push(p)}
  const lastGlobal=readCwsPage(await read(cwsQuery(contract,1,false),'json'));readCwsHome(await read(HOME))
  need(lastGlobal.totalHits===global.totalHits&&isDeepStrictEqual(lastGlobal.aggregations.compliment,global.aggregations.compliment),'Closing native country inventory changed')
  const rows=opening.flatMap(p=>p.queryResult),lastRows=closing.flatMap(p=>p.queryResult),firstById=new Map(),lastById=new Map(),conflicting=new Set(),references=new Map()
  for(const [phase,records,index]of[['opening',rows,firstById],['closing',lastRows,lastById]])for(const r of records){
   if(index.has(r.id)){if(phase==='opening')audit.duplicateIndiaRecords.push({id:r.id,reference:r.ref,identical:isDeepStrictEqual(index.get(r.id),r)});if(!isDeepStrictEqual(index.get(r.id),r))conflicting.add(r.id)}else index.set(r.id,r)
  }
  audit.uniqueIndiaRecords=firstById.size;audit.openingClosingPagesIdentical=opening.every((p,i)=>isDeepStrictEqual(p,closing[i]));audit.openingRows=rows.length;audit.closingRows=lastRows.length
  const jobs=[]
  for(const [id,r]of firstById){try{
   const last=lastById.get(id);need(last&&!conflicting.has(id)&&isDeepStrictEqual(r,last),'Closing vacancy missing or native identity/criteria changed')
   const job=readCwsRole(r,at);need(!references.has(r.ref),'Duplicate native reference across distinct public IDs');references.set(r.ref,id)
   jobs.push({...job,sourceClosingReconciled:true,sourceNativeOpeningClosingMatch:true})
  }catch(error){audit.heldNativeRoles.push({id,reference:r.ref,reason:error.message})}}
  const returned=jobs.slice(0,cap),complete=count===pageCount&&audit.openingClosingPagesIdentical&&firstById.size===global.indiaCount&&lastById.size===global.indiaCount&&jobs.length===global.indiaCount&&returned.length===jobs.length&&jobs.every(j=>j.sourceDetailComplete)
  Object.assign(audit,io.stats(),{indiaPagesFetched:count,expectedIndiaPages:pageCount,openingGlobalCountryFacet:global.aggregations.compliment,closingGlobalCountryFacet:lastGlobal.aggregations.compliment})
  return finish(returned,complete,complete?'complete-current-declared-CWS-India-inventory-and-native-criteria':'current-CWS-India-inventory-unreconciled;reported-'+global.indiaCount+';unique-'+firstById.size+';duplicates-'+audit.duplicateIndiaRecords.length+';held-'+audit.heldNativeRoles.length+(count<pageCount?';page-cap':'')+(returned.length<jobs.length?';job-cap':''))
 }finally{io.close()}
}
