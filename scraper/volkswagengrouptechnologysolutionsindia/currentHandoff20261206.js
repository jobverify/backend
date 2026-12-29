import {parse} from 'acorn'
import {isDeepStrictEqual} from 'node:util'
import {activeScripts,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const SOURCE='volkswagengrouptechnologysolutionsindia'
const HOME='https://www.vwg-digitalsolutions.in/',CANONICAL='https://vwg-digitalsolutions.in/'
const PORTAL='https://jobs.volkswagen-group.com/?locale=en_US',SEARCH='https://jobs.volkswagen-group.com/search/'
const failure=message=>Object.assign(Error('Volkswagen current public inventory: '+message),{softFailure:true,abortRetries:true,failureKind:'parser_or_contract_error',lifecycleCleanupAllowed:false})
const need=(ok,message)=>{if(!ok)throw failure(message)}
// Exact employer fields reviewed in the complete current group inventory.
// Unknown names (including a newly published target-company alias) cannot be
// excluded by a fuzzy group-name match or silently converted to India zero.
const OTHER_EMPLOYERS=new Set([
 'AUDI MEXICO S.A. de C.V.','Audi Canada, Inc.','CARIAD SE','Electrify America, LLC','Porsche Albania Sh.p.k.','Porsche BH d.o.o.',
 'Porsche Hungaria Kereskedelmi Kft.','Porsche Inter Auto Ukraine TOV','Porsche Inter Auto d.o.o.','Porsche Leasing Ukraine TOV',
 'Porsche Macedonia d.o.o.e.l. Skopje','Porsche SCG d.o.o. Beograd','Porsche Ukraine TOV','Porsche Versicherungsagentur TOV',
 'SIVA – Sociedade de Importação de Veículos Automóveis, S.A.','Soauto VGRP - Comércio de Automóveis, S.A.','VOLKSWAGEN BANK GMBH',
 'VOLKSWAGEN GROUP ITALIA S.P.A.','VOLKSWAGEN SERVICIOS S.A. DE C.V.','VW Credit Canada, Inc.','VW Credit, Inc.','VW Group Charging GmbH',
 'VW Infotainment GmbH','VW Osnabrück GmbH','VW Participações','Volkswagen AG','Volkswagen Autoeuropa, Portugal',
 'Volkswagen Group Canada, Inc.','Volkswagen Group Sales Middle East FZCO','Volkswagen Group Services Mexico, S.A. de C.V.',
 'Volkswagen Group Services Sucursal en España','Volkswagen Group Services, Portugal','Volkswagen Group Services, s.r.o.',
 'Volkswagen Group Singapore Pte Ltd','Volkswagen Group of America, Inc.','Volkswagen Renting, Unipessoal Lda.',
 'Volkswagen US-Holding, Inc.','Volkswagen of Mexico, S.A. de C.V.','Škoda Auto',
])
// These employers were distinguished in both native listing passes by their
// exact employer field, branded channel, and published workplace country.
const OTHER_EMPLOYER_MARKETS = new Map([
 ['Automobili Lamborghini S.p.A.', { path: '/Lamborghini/job/', country: 'IT' }],
 ['Volkswagen Group Services, Poland', { path: '/Volkswagen-Group-Services/job/', country: 'PL' }],
 ['Porsche Inter Auto S d.o.o.', { path: '/Porsche-Holding-Serbia/job/', country: 'RS' }],
 ['SIVA Serviços – Assessoria Financeira e Administrativa, S.A.', { path: '/Porsche_Holding_Portugal/job/', country: 'PT' }],
 ['Porsche Leasing d.o.o. Podgorica', { path: '/PHS-Montenegro/job/', country: 'ME' }],
])
function isOtherEmployer(job) {
 if (OTHER_EMPLOYERS.has(job.employer)) return true
 const market = OTHER_EMPLOYER_MARKETS.get(job.employer)
 if (!market) return false
 const country = /^[^,]+, ([A-Z]{2})(?:, [A-Z0-9-]+)?$/.exec(job.location)?.[1]
 return country === market.country && new URL(job.url).pathname.startsWith(market.path)
}
export function readCurrentEmployerHandoff(html){
 const d=readNativeDocument(html),buttons=d.nodes(n=>n.tag==='button'&&!Object.hasOwn(n.attrs,'disabled')&&n.attrs['aria-disabled']!=='true'&&n.attrs.id==='portalway'&&n.attrs['data-bs-target']==='#sapPortalModal'&&n.attrs['data-bs-toggle']==='modal')
 need(buttons.length===1&&d.text(buttons[0])==='APPLY FOR JOB OPPORTUNITIES','Active employer careers control changed')
 need(d.text(d.nodes(n=>n.tag==='root')[0]).includes('Volkswagen Group Digital Solutions [India]'),'Current employer identity changed')
 // Only the explicitly targeted modal is opened for inspection. Templates,
 // comments and unrelated hidden subtrees never establish the handoff.
 const marker=html.match(/<div\b[^>]*\bid="sapPortalModal"[^>]*>/g)
 need(marker?.length===1&&marker[0].includes('aria-hidden="true"'),'Declared careers modal changed')
 const opened=readNativeDocument(html.replace(marker[0],marker[0].replace('aria-hidden="true"','aria-hidden="false"')))
 const modals=opened.nodes(n=>n.attrs.id==='sapPortalModal')
 need(modals.length===1&&opened.nodes(n=>n.tag==='button'&&!Object.hasOwn(n.attrs,'disabled')&&n.attrs['aria-disabled']!=='true'&&n.attrs.id==='jobbtn'&&n.attrs.onclick==='jobclick()'&&opened.text(n)==='Accept',modals[0]).length===1,'Declared modal navigation changed')
 const functions=[]
 for(const code of activeScripts(html)){try{const ast=parse(code,{ecmaVersion:'latest'});functions.push(...ast.body.filter(n=>n.type==='FunctionDeclaration'&&n.id?.name==='jobclick'))}catch{/* Non-navigation client scripts are not executed. */}}
 need(functions.length===1&&functions[0].params.length===0,'Current navigation function absent/ambiguous')
 const opens=functions[0].body.body.filter(n=>n.type==='ExpressionStatement'&&n.expression.type==='CallExpression'&&n.expression.callee.type==='MemberExpression'&&!n.expression.callee.computed&&n.expression.callee.object.name==='window'&&n.expression.callee.property.name==='open')
 need(opens.length===1&&opens[0].expression.arguments.length===1&&opens[0].expression.arguments[0].type==='Literal'&&opens[0].expression.arguments[0].value===PORTAL,'Current public portal destination changed')
 return PORTAL
}
export function readCurrentGroupPage(html,url){
 const d=readNativeDocument(html),labels=d.nodes(n=>d.hasClass(n,'pagination-label-row')).map(d.text),unique=[...new Set(labels)]
 need(unique.length===1,'Native pagination counters missing/ambiguous')
 const counter=unique[0].match(/^Results (\d+) [–-] (\d+) of (\d+) Page (\d+) of (\d+)$/)
 need(counter,'Native results/page counters changed')
 const [start,end,total,page,pages]=counter.slice(1).map(Number),offset=Number(new URL(url).searchParams.get('startrow')??0)
 need(total>0&&total<=500&&start===offset+1&&end===Math.min(offset+25,total)&&page===offset/25+1&&pages===Math.ceil(total/25),'Native page range/count mismatch')
 const rows=d.nodes(n=>n.tag==='tr'&&d.hasClass(n,'data-row')),jobs=[]
 need(rows.length===end-start+1,'Native row count differs from published range')
 for(const row of rows){
  const cell=header=>{const found=row.children.filter(n=>typeof n!=='string'&&n.tag==='td'&&n.attrs.headers===header&&!n.inert);need(found.length===1,'Native column absent/ambiguous: '+header);return found[0]}
  const links=d.nodes(n=>n.tag==='a'&&n.attrs.href?.includes('/job/'),cell('hdrTitle')),urls=[...new Set(links.map(n=>new URL(n.attrs.href,url).href))],titles=[...new Set(links.map(d.text))]
  need(urls.length===1&&titles.length===1&&titles[0],'Native vacancy identity ambiguous')
  const role=new URL(urls[0]),id=role.pathname.match(/\/job\/[^/]+\/(\d+)\/$/)?.[1]
  need(role.origin===new URL(SEARCH).origin&&!role.username&&!role.password&&!role.search&&!role.hash&&id,'Native vacancy URL identity changed')
  const employer=d.text(cell('hdrFacility')),location=d.text(cell('hdrLocation')),postingDate=d.text(cell('hdrDate'))
  need(employer&&location&&postingDate,'Explicit native employer/location/date absent')
  jobs.push({id,title:titles[0],url:role.href,employer,location,postingDate})
 }
 const next=[]
 for(const link of d.nodes(n=>n.tag==='a'&&n.attrs.href)){
  const u=new URL(link.attrs.href,url);if(u.origin!==new URL(SEARCH).origin||u.pathname!=='/search/'||!u.searchParams.has('startrow'))continue
  const nextOffset=Number(u.searchParams.get('startrow'))
  if(u.searchParams.get('q')===''&&u.searchParams.get('sortColumn')==='referencedate'&&u.searchParams.get('sortDirection')==='desc'&&u.searchParams.get('searchby')==='location'&&u.searchParams.get('d')==='10'&&[...u.searchParams.keys()].length===6&&Number.isSafeInteger(nextOffset)&&nextOffset>=0&&nextOffset<total&&nextOffset%25===0)next.push({offset:nextOffset,url:u.href})
 }
 return{start,end,total,page,pages,jobs,next:[...new Map(next.map(n=>[n.offset,n])).values()]}
}
export async function runCurrentHandoff(options={}){
 const at=(typeof options.now==='function'?options.now():options.now)??new Date().toISOString(),signal=options.signal,denied=new Map(),audit={source:SOURCE,originalResponses:[],lifecycleCleanupAllowed:false}
 need(Number.isFinite(Date.parse(at)),'Invalid observation clock');signal?.throwIfAborted()
 const read=async url=>{
  signal?.throwIfAborted();const origin=new URL(url).origin;if(denied.has(origin))throw denied.get(origin)
  const r=await (options.fetchImpl??globalThis.fetch)(url,{method:'GET',redirect:'manual',credentials:'omit',signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(20000)])}),body=await r.text(),headers=Object.fromEntries(r.headers.entries()),receipt={url,status:r.status,finalUrl:r.url||url,headers}
  audit.originalResponses.push(receipt);need(Buffer.byteLength(body)<=4*1024*1024,'Response body exceeds source budget')
  if([401,403,406,407,429,451].includes(r.status)||headers['cf-mitigated']==='challenge'||/captcha|challenge/i.test(headers.location??'')||/<title[^>]*>\s*(?:Just a moment|Access Denied|Attention Required)/i.test(body)){
   const error=Object.assign(failure('Public origin access denied'),{status:r.status,url,failureKind:'blocked_or_access_denied',originalResponse:{...receipt,body}});denied.set(origin,error);throw error
  }
  need(receipt.finalUrl===url,'Unreviewed redirect');return{...receipt,body}
 }
 let root=await read(HOME)
 if(root.status===301){need(new URL(root.headers.location,HOME).href===CANONICAL,'Employer canonical redirect changed');root=await read(CANONICAL)}
 need(root.status===200,'Employer homepage unavailable');readCurrentEmployerHandoff(root.body)
 const portal=await read(PORTAL);need(portal.status===200,'Declared group portal unavailable')
 const portalDoc=readNativeDocument(portal.body)
 need(portalDoc.nodes(n=>n.tag==='a'&&n.attrs.href==='/search/').length>0&&portalDoc.nodes(n=>n.tag==='form'&&n.attrs.method==='get'&&n.attrs.action==='/search/').length===1,'Current public search declaration changed')
 const maxPages=Math.min(options.maxPages??20,20),opening=[],queue=[{offset:0,url:SEARCH}],seen=new Set([0])
 need(Number.isSafeInteger(maxPages)&&maxPages>0,'Invalid page limit')
 while(queue.length){
  need(opening.length<maxPages,'Native inventory exceeds page limit');queue.sort((a,b)=>a.offset-b.offset)
  const entry=queue.shift(),response=await read(entry.url);need(response.status===200,'Native listing unavailable')
  const page=readCurrentGroupPage(response.body,entry.url);need(!opening.length||page.total===opening[0].page.total,'Opening inventory count changed');opening.push({...entry,page})
  for(const next of page.next)if(!seen.has(next.offset)){seen.add(next.offset);queue.push(next)}
 }
 const total=opening[0].page.total,jobs=opening.flatMap(p=>p.page.jobs)
 need(opening.length===opening[0].page.pages&&jobs.length===total&&new Set(jobs.map(j=>j.id)).size===total,'Current global pagination/identity gap')
 for(const entry of opening){const response=await read(entry.url);need(response.status===200,'Closing listing unavailable');const closing=readCurrentGroupPage(response.body,entry.url);need(isDeepStrictEqual(closing,entry.page),'Closing inventory differs')}
 const unqualified=jobs.filter(job=>!isOtherEmployer(job))
 need(unqualified.length===0,'Target or unreviewed employer vacancies require current country/detail qualification: '+[...new Set(unqualified.map(j=>j.employer))].join('; '))
 Object.assign(audit,{globalUniqueJobs:jobs.length,globalReportedTotal:total,pages:opening.length,openingClosingMatched:true,excludedEmployerNames:[...new Set(jobs.map(j=>j.employer))],targetEmployerJobs:0,complete:true,lifecycleCleanupAllowed:true})
 const output=[];Object.defineProperty(output,'nativeCollectionEvidence',{value:audit,configurable:true})
 attachSourceObservationEvidence(output,{source:SOURCE,recordKind:'vacancy-rows',observedRecordCount:jobs.length,observedVacancyCount:jobs.length,sourceScopeComplete:true})
 return attachInventoryEvidence(output,{status:'verified-empty',surface:SEARCH,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,reportedTotal:0,indiaFacetCount:0,pagesFetched:opening.length*2,verifiedAt:at,reason:'complete-current-employer-declared-group-inventory;all-native-employers-are-reviewed-other-companies;target-employer-zero'})
}
