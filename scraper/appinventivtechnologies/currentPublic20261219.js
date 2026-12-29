import fs from'node:fs'
import{createHash}from'node:crypto'
import{isDeepStrictEqual}from'node:util'
import{parse}from'acorn'
import{readNativeDocument,readNativeAttributeTokens,activeHead}from'../../scraper-support/utils/activeNativeHtml.js'
import{readVisibleNativeDocument}from'../../scraper-support/utils/visibleNativeHtml.js'
import{createCorporateFeedReader}from'../../scraper-support/utils/currentCorporateFeed20261118.js'
import{disposeResponseBody}from'../../scraper-support/shared/responseBodyDisposal.js'
import{attachInventoryEvidence}from'../../scraper-support/utils/inventoryEvidence.js'
import{attachSourceObservationEvidence}from'../../scraper-support/utils/sourceObservationEvidence.js'
const entry='https://appinventiv.com/career/',profile=JSON.parse(fs.readFileSync(new URL('./currentPublic20261219.profile.json',import.meta.url)))
const reviewedPrograms=[
 profile.programs,
 [
  {...profile.programs[0],url:'https://appinventiv.com/wp-content/themes/twentynineteen-child/js/career_old.js?ver=1798457918'},
  {url:'https://appinventiv.com/wp-content/themes/twentynineteen-child/js/career-apply.js?ver=1798457918',
   bytes:24975,sha256:'33eacb397d22ab238ce134d0770eb7b17fd8ebbd7e4e15c8864321c98b5bd370'},
 ],
]
const sha=v=>createHash('sha256').update(v).digest('hex'),cls=(n,c)=>(n.attrs.class||'').split(/\s+/).includes(c),norm=s=>s.replace(/\s+/g,' ').trim()
const need=(ok,reason)=>{if(!ok)throw Object.assign(Error('AppInventiv current public contract: '+reason),{abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
function scoped(doc){
 const global=doc.nodes,visible=new Set(global(()=>true)),inside=(n,p)=>!visible.has(n)?[]:[...(p(n)?[n]:[]),...n.children.filter(n=>typeof n!=='string').flatMap(n=>inside(n,p))]
 return{...doc,nodes:(p,root)=>root?inside(root,p):global(p)}
}
function authoredClientDeclarations(html,all,parents){
 // These exact three declarations, in this order, are the reviewed authority
 // for activating the modal shells. A matching URL or parseable data block is
 // insufficient: configuration and clients must retain their executable HTML
 // declarations. Pin the original direct body context as well as namespace;
 // the lightweight shared tree does not model every MathML integration rule.
 const ids=['careerjsold-js','career-apply-js-extra','career-apply-js']
 const scripts=all.filter(n=>n.tag==='script'&&(ids.includes(n.attrs.id)||/\/career[^/]*\.js(?:\?|$)/.test(n.attrs.src||'')))
 need(scripts.length===ids.length,'current authored client declarations changed')
 const programs=reviewedPrograms.find(([modal,apply])=>scripts[0].attrs.src===modal.url&&scripts[2].attrs.src===apply.url)
 need(programs,'authored executable script attributes changed')
 const expected=[
  {id:'careerjsold-js',defer:'',src:programs[0].url},
  {id:'career-apply-js-extra'},
  {id:'career-apply-js',defer:'',src:programs[1].url},
 ]
 for(const [i,n]of scripts.entries()){
  const ancestors=[];for(let p=parents.get(n);p;p=parents.get(p))ancestors.unshift(p)
  need(!n.inert&&n.sourceNamespace==='html'&&isDeepStrictEqual(ancestors.map(p=>p.tag),['root','html','body'])&&ancestors.every(p=>!p.inert&&!p.nativeTagUnqualified&&(p.tag==='root'||p.sourceNamespace==='html')),'authored client is not in the reviewed active HTML body context')
  const opening=html.slice(n.sourceStart,n.sourceOpenEnd)
  need(/^<script[\t\n\f\r >]/i.test(opening)&&! /\/\s*>$/.test(opening)&&Number.isInteger(n.sourceCloseStart),'unqualified authored script boundary')
  const attributes=readNativeAttributeTokens(opening.slice(7,-1))
  need(attributes.length===Object.keys(expected[i]).length&&new Set(attributes.map(([key])=>key)).size===attributes.length&&isDeepStrictEqual(Object.fromEntries(attributes),expected[i])&&isDeepStrictEqual(n.attrs,expected[i]),'authored executable script attributes changed')
  if(n.attrs.src)need(!n.raw.trim(),'external authored client contains unreviewed inline content')
 }
 return {configuration:scripts[1],programs}
}
function model(html){
 const doc=scoped(readVisibleNativeDocument(html,{strict:true})),canonical=doc.nodes(n=>n.tag==='link'&&n.attrs.rel==='canonical')
 need(isDeepStrictEqual(activeHead(html).titles,['Careers at Appinventiv | Build the Future of Digital'])&&canonical.length===1&&canonical[0].attrs.href===entry&&!doc.nodes(n=>n.tag==='base').length,'publisher identity changed')
 const raw=readNativeDocument(html,{sourceRanges:true}),all=[],parents=new Map()
 const walk=(n,parent)=>{all.push(n);parents.set(n,parent);for(const child of n.children)if(typeof child!=='string')walk(child,n)}
 raw.nodes(n=>n.tag==='root').forEach(root=>walk(root,null))
 const {configuration,programs}=authoredClientDeclarations(html,all,parents)
 let ast;try{ast=parse(configuration.raw,{ecmaVersion:'latest'})}catch{need(false,'native application configuration changed')}
 const declaration=ast.body.length===1&&ast.body[0].type==='VariableDeclaration'&&ast.body[0].declarations.length===1?ast.body[0].declarations[0]:null
 need(declaration?.id.type==='Identifier'&&declaration.id.name==='appinCareerApply'&&declaration.init?.type==='ObjectExpression','native application configuration changed')
 const config={}
 for(const p of declaration.init.properties){need(p.type==='Property'&&!p.computed&&!p.method&&p.kind==='init'&&p.key.type==='Literal'&&p.value.type==='Literal'&&typeof p.value.value==='string'&&!Object.hasOwn(config,p.key.value),'unqualified application configuration');config[p.key.value]=p.value.value}
 need(Object.keys(config).sort().join('|')==='action|ajaxUrl|nonce'&&config.ajaxUrl==='https://appinventiv.com/wp-admin/admin-ajax.php'&&config.action==='appin_jobs_apply'&&/^[a-f0-9]{10}$/.test(config.nonce),'native application configuration identity changed')
 // Modal activation deliberately changes only its shell. Keep the complete
 // current inherited inline styles bound before projecting that known shell;
 // an added/changed rule cannot disappear with the extracted fragment.
 need(isDeepStrictEqual(all.filter(n=>n.tag==='style').map(n=>({attrs:n.attrs,sha256:sha(n.raw||'')})),profile.inlineStyles),'complete inherited inline styles changed')
 const modals=all.filter(n=>/^JobModal/.test(n.attrs.id||'')),controls=doc.nodes(n=>n.tag==='a'&&cls(n,'job-desc-button')),ids=new Set(),rows=[]
 need(controls.length>0&&controls.length<=100&&modals.length===controls.length,'role control/modal inventory unqualified')
 for(const control of controls){
  const target=control.attrs['data-target'];need(/^#JobModal[1-9]\d{0,8}$/.test(target||'')&&control.attrs.href==='javascript:void(0)'&&control.attrs.role==='button'&&!Object.hasOwn(control.attrs,'disabled')&&control.attrs['aria-disabled']!=='true','native role activation control changed')
  const id=target.slice('#JobModal'.length);need(!ids.has(id),'duplicate native role control');ids.add(id)
  const found=modals.filter(n=>n.attrs.id===target.slice(1));need(found.length===1,'duplicate or missing native modal identity')
  const modal=found[0]
  need(!parents.get(modal)?.inert&&modal.attrs['data-job-id']===id&&modal.attrs['aria-hidden']==='true'&&modal.attrs.role==='dialog'&&modal.attrs.class==='modal fade job_modal'&&!Object.hasOwn(modal.attrs,'hidden')&&!Object.hasOwn(modal.attrs,'inert')&&!Object.hasOwn(modal.attrs,'style'),'native modal root is not the reviewed activation target')
  // Only the exact known modal shell is activated by the reviewed client.
  // Descendant hidden/inert/template boundaries stay intact in this projection.
  const fragment=scoped(readVisibleNativeDocument('<div>'+html.slice(modal.sourceOpenEnd,modal.sourceCloseStart)+'</div>',{strict:true}))
  const one=(selector,root)=>{const matches=fragment.nodes(selector,root);need(matches.length===1,'complete role modal field unavailable');return matches[0]}
  const title=fragment.text(one(n=>cls(n,'job-pos-title'))),location=fragment.text(one(n=>cls(n,'job-pos-location')))
  const nativeTitle=doc.nodes(n=>cls(n,'pos-name'),control),nativeLocation=doc.nodes(n=>cls(n,'location'),control)
  need(nativeTitle.length===1&&nativeLocation.length===1&&title===doc.text(nativeTitle[0])&&location===doc.text(nativeLocation[0]),'modal title/location conflicts with its native listing')
  const apply=fragment.nodes(n=>cls(n,'careersubmit'));need(apply.length===2,'role application controls unavailable')
  for(const c of apply){need(c.attrs['data-job-id']===id&&c.attrs.id===id&&norm(c.attrs['data-text']||'')===title&&!Object.hasOwn(c.attrs,'hidden'),'role application identity changed');const buttons=fragment.nodes(n=>n.tag==='button',c);need(buttons.length===1&&fragment.text(buttons[0])==='Apply Now'&&!Object.hasOwn(buttons[0].attrs,'disabled'),'role application control changed')}
  const criteria=one(n=>cls(n,'job-desc-prose')),headings=fragment.nodes(n=>n.tag==='h3',criteria).map(fragment.text)
  need(isDeepStrictEqual(headings,['About the Role','Qualification']),'complete authored criteria headings changed')
  const description=fragment.text(criteria),metadata=fragment.nodes(n=>cls(n,'job-meta-chip')).map(fragment.text)
  need(description.length>=300&&metadata.length===3&&metadata.every(Boolean),'native full criteria or metadata unavailable')
  rows.push({id,title,location,metadata,description,applicationContext:{nativeJobId:id,title,modal:target}})
 }
 return{rows,programs,application:{ajaxUrl:config.ajaxUrl,action:config.action}}
}
function qualification(row){
 const text=[row.title,row.location,row.description].join('\n').normalize('NFKC')
 if(/\b(?:this (?:position|role|job) is (?:closed|filled)|no longer accepting applications|applications (?:are )?closed)\b/i.test(text))return'authored-role-closed'
 for(const m of text.matchAll(/\b(?:work(?:place)?\s+country|job\s+country|country)\s*:\s*([^.;\r\n]*)/gi))if(!/^(?:India|IN)$/i.test(m[1].trim()))return'authored-country-contradiction'
 if(row.location!=='Noida, Uttar Pradesh')return'unqualified-workplace-country'
 return null
}
async function notify(callback,audit,signal){
 signal.throwIfAborted();if(!callback)return
 await new Promise((resolve,reject)=>{let ended=false;const finish=(fn,v)=>{if(ended)return;ended=true;signal.removeEventListener('abort',abort);fn(v)},abort=()=>finish(reject,signal.reason);signal.addEventListener('abort',abort,{once:true});Promise.resolve().then(()=>{signal.throwIfAborted();return callback(structuredClone(audit))}).then(v=>finish(resolve,v),e=>finish(reject,e))});signal.throwIfAborted()
}
export async function runCurrentAppInventivPublic(options={}){
 options.signal?.throwIfAborted();need(!options.fetchText&&!options.fetchPage&&!options.fetchJson,'complete native HTTP metadata required')
 const maxJobs=options.maxJobs??0,maxRequests=options.maxRequests??8
 need(Number.isSafeInteger(maxJobs)&&maxJobs>=0&&Number.isSafeInteger(maxRequests)&&maxRequests>0&&maxRequests<=128,'invalid caller limits')
 const kinds=new Map([[entry,'html'],...reviewedPrograms.flat().map(p=>[p.url,'js'])]),denied=new Set(),fetchImpl=options.fetchImpl||globalThis.fetch
 const reader=createCorporateFeedReader('appinventivtechnologies',{signal:options.signal,sourceTimeoutMs:120000,maxRequests:Math.min(maxRequests,16),fetchImpl:async(url,init)=>{
  need(kinds.has(url)&&!denied.has(new URL(url).origin),'request outside authored public cohort');const r=await fetchImpl(url,{...init,redirect:'manual'})
  if(init.signal.aborted){await disposeResponseBody(r,{bestEffort:true});init.signal.throwIfAborted()}
  if([401,403,429].includes(r.status)){denied.add(new URL(url).origin);await disposeResponseBody(r,{bestEffort:true});throw Object.assign(Error('AppInventiv public origin denied'),{status:r.status,abortRetries:true,softFailure:true,failureKind:'blocked_or_access_denied',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
  const mime=kinds.get(url)==='html'?/^text\/html(?:;|$)/i:/^(?:text|application)\/(?:java|ecma)script(?:;|$)/i
  if(r.status!==200||r.url!==url||!mime.test(r.headers.get('content-type')||'')){await disposeResponseBody(r,{bestEffort:true});need(false,'response status, origin/path or MIME changed')}return r
 }})
 const round=async()=>{const current=model((await reader.readPage(entry)).html);for(const p of current.programs){const body=(await reader.readPage(p.url)).html;need(Buffer.byteLength(body)===p.bytes&&sha(body)===p.sha256,'complete authored career client changed')}return current}
 const opening=await round(),closing=await round();need(isDeepStrictEqual(opening,closing),'closing native membership, full criteria or application context changed')
 const jobs=[],failures=[],stamp=(options.now||(()=>new Date().toISOString()))()
 for(const row of opening.rows){const reason=qualification(row);if(reason){failures.push({id:row.id,reason,nativeRecord:row});continue}
  jobs.push({source:'appinventivtechnologies',company:'AppInventiv Technologies',companyDomain:'appinventiv.com',companyCareerPage:entry,atsPlatform:'official-company-careers',jobId:row.id,requisitionId:null,sourceJobIdType:'native-cms-opening-id',title:row.title,department:row.metadata[0],employmentType:row.metadata[1],experienceRequired:row.metadata[2],location:row.location+', India',city:'Noida',state:'Uttar Pradesh',country:'India',sourceCountryEvidence:{method:'native-city-state',nativeWorkplace:row.location,countryInferredFromCity:true},sourceUrl:entry+'#JobModal'+row.id,applyUrl:entry+'#JobModal'+row.id,link:entry+'#JobModal'+row.id,sourceNativeApplicationContext:row.applicationContext,sourceNativeListing:structuredClone(row),jobDescription:row.description,sourceDescription:row.description,postingDate:null,closingDate:null,sourceDetailComplete:true,nativeRoleClosingReconciled:true,applicationValidationQualified:false,sourceScopeComplete:false,sourceListingComplete:false,lifecycleCleanupAllowed:false,scrapedAt:stamp})
 }
 const omitted=maxJobs>0?Math.max(0,jobs.length-maxJobs):0;if(omitted)jobs.length=maxJobs
 const audit={source:'appinventivtechnologies',observedListingCount:opening.rows.length,nativeOpeningRecords:opening.rows,nativeClosingRecords:closing.rows,nativeApplicationDeclaration:opening.application,failures,jobLimitOmittedCount:omitted,closingMatches:true,receipts:reader.receipts,sourceScopeComplete:false,lifecycleCleanupAllowed:false,websiteJavaScriptExecuted:false,applicationSubmitted:false,companyGlobalTotal:null,companyIndiaTotal:null}
 attachSourceObservationEvidence(jobs,{source:'appinventivtechnologies',recordKind:'vacancy-rows',observedRecordCount:opening.rows.length,observedVacancyCount:opening.rows.length,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null});Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 await notify(options.onAudit,audit,reader.signal);options.signal?.throwIfAborted()
 return attachInventoryEvidence(jobs,{status:'coverage-gap',surface:entry,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:reader.receipts.length,reportedTotal:null,indiaFacetCount:null,verifiedAt:stamp,reason:'current-role-bound-native-modal-criteria-and-closing-reconciled;native-city-state;other-country-pagination-and-company-scope-unverified'})
}
