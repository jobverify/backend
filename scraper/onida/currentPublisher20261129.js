import {activeHead,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {createBoundedPublicCareerTransport} from '../../scraper-support/utils/boundedPublicCareerTransport.js'
import {nativeContract} from '../../scraper-support/utils/currentDeclaredNativeRead.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

const HOME='https://onida.com/',LIFE='https://onida.com/life-at-onida/',CTA='Discover Current Openings Now'
const TITLES=new Map([[HOME,'Onida - TVs, ACs & Home Appliances | India Ka Onida'],[LIFE,'Life at Onida | Culture, Careers & Employee Experiences']])
const check=(ok,message)=>nativeContract(ok,'Onida current publisher: '+message)
const clean=node=>!Object.keys(node.attrs).some(key=>key.startsWith('on'))&&!Object.hasOwn(node.attrs,'disabled')&&node.attrs['aria-disabled']?.toLowerCase()!=='true'
const lifeHref=value=>value==='https://onida.com/life-at-onida'||value===LIFE
const lifeLabel=value=>/^Life\s*@\s*Onida$/.test(value)
const recruitment=/(?:\bcareers?\b|\bjobs?\b|\bopenings?\b|\bvacanc(?:y|ies)\b|\bapply (?:now|here)\b|join (?:us|our team)|greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs|smartrecruiters|ripplehire)/i

function isWidgetPlaceholder(document, anchor, widgetId) {
 const widgets = document.nodes(node => node.attrs.id === widgetId)
 return widgets.length === 1 && clean(anchor) && anchor.attrs.href === '#'
  && Object.keys(anchor.attrs).every(attribute => ['href', 'class'].includes(attribute))
  && document.nodes(node => node === anchor, widgets[0]).length === 1
}

function publisher(html,url){
 if (/<title[^>]*>\s*(?:Just a moment|Attention Required|Access Denied|Robot Check|Verify you are human)/i.test(html)
  || /\/cdn-cgi\/challenge-platform|id=["']challenge-form["']/i.test(html)) {
  throw Object.assign(Error('Onida current publisher: public access challenge'), {
   softFailure:true,upstreamOutage:true,abortRetries:true,accessChallenge:true,
   failureKind:'blocked_or_access_denied',sourceScopeComplete:false,lifecycleCleanupAllowed:false,
  })
 }
 const doc=readNativeDocument(html,{sourceRanges:true}),heads=doc.nodes(n=>n.tag==='head'),head=activeHead(html)
 check(heads.length===1,'active publisher head unavailable')
 check(!doc.nodes(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']||'')).length,'publisher navigation changed')
 check(head.titles.length===1&&head.titles[0]===TITLES.get(url)&&doc.nodes(n=>n.tag==='title',heads[0]).length===1,'publisher title changed')
 const canonical=doc.nodes(n=>n.tag==='link'&&(n.attrs.rel||'').split(/\s+/).includes('canonical'))
 check(canonical.length===1&&canonical[0].attrs.href===url&&doc.nodes(n=>n===canonical[0],heads[0]).length===1,'publisher canonical changed')
 for(const [property,value]of [['og:url',url],['og:site_name','Onida'],['og:title',TITLES.get(url)]]){const nodes=doc.nodes(n=>n.tag==='meta'&&n.attrs.property===property);check(nodes.length===1&&nodes[0].attrs.content===value&&doc.nodes(n=>n===nodes[0],heads[0]).length===1,'publisher metadata changed')}
 const anchors=doc.nodes(n=>n.tag==='a'),handoffs=anchors.filter(n=>lifeLabel(doc.text(n)))
 check(handoffs.length===1&&clean(handoffs[0])&&lifeHref(handoffs[0].attrs.href),'active employer Life@Onida handoff changed')
 check(!doc.nodes(n=>n.tag==='form'||n.tag==='iframe').length,'active publisher form or iframe needs review')
 for(const script of doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')){let data;try{data=JSON.parse(script.raw)}catch{check(false,'native structured publication changed')}
  const hasJob=value=>value&&typeof value==='object'&&(value['@type']==='JobPosting'||Array.isArray(value['@type'])&&value['@type'].includes('JobPosting')||Object.values(value).some(v=>Array.isArray(v)?v.some(hasJob):v&&typeof v==='object'&&hasJob(v)))
  check(!hasJob(data),'new native JobPosting publication requires a fresh vacancy contract')
 }
 const ctas=anchors.filter(n=>doc.text(n)===CTA)
 if(url===LIFE){
  check(doc.nodes(n=>n.tag==='h1'&&doc.text(n)==='life@onida').length===1,'active Life@Onida heading changed')
  const [cta] = ctas
  check(ctas.length === 1 && clean(cta) && cta.attrs.href === '#'
   && (doc.hasClass(cta,'common_cta') || doc.hasClass(cta,'elementor-button')
    && doc.hasClass(cta,'elementor-button-link') && isWidgetPlaceholder(doc,cta,'lao-cta')),
  'active placeholder openings invitation changed')
 }
 else check(ctas.length===0,'homepage recruitment publication changed')
 for(const anchor of anchors){const label=doc.text(anchor),href=anchor.attrs.href||''
  if(!recruitment.test(label+' '+href))continue
  const breadcrumb = label === 'Careers' && (href === '' && clean(anchor) || isWidgetPlaceholder(doc,anchor,'lao-bc'))
  check(lifeLabel(label)&&lifeHref(href)&&clean(anchor)||url===LIFE&&(anchor===ctas[0]||breadcrumb),'new active recruitment declaration requires review')
 }
 return{doc,invitation:ctas[0]?{label:doc.text(ctas[0]),declaredTarget:ctas[0].attrs.href,sourceNativeHtml:html.slice(ctas[0].sourceStart,ctas[0].sourceEnd)}:null}
}

function discovery(audit,firstParty){
 const jobs=[]
 attachSourceObservationEvidence(jobs,{source:'onida',recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null})
 Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
 return attachInventoryEvidence(jobs,{status:'discovery-only',surface:LIFE,firstParty,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:null,indiaFacetCount:null,reason:'publisher-culture-page-and-placeholder-invitation-only;vacancy-country-employer-identity-and-criteria-unresolved'})
}

export function legacyOnidaDiscovery(){
 return discovery({source:'onida',recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyIndiaTotal:null,companyGlobalTotal:null,metadataFreeHistoricalControl:true,currentNativePublicationVerified:false},false)
}

export async function runCurrentOnida(options={}){
 options.signal?.throwIfAborted()
 const io=createBoundedPublicCareerTransport({...options,source:'onida',allowedURL:(url,method)=>method==='GET'&&(url===HOME||url===LIFE)})
 try{
  publisher(await io.fetchText(HOME),HOME)
  const {invitation}=publisher(await io.fetchText(LIFE),LIFE)
  const audit={source:'onida',recordKind:'hiring-signals',observedRecordCount:1,observedVacancyCount:0,sourceScopeComplete:false,lifecycleCleanupAllowed:false,companyIndiaTotal:null,companyGlobalTotal:null,qualifiedIndiaJobs:0,currentNativePublicationVerified:true,metadataFreeHistoricalControl:false,externalProgrammesReviewed:false,websiteJavaScriptExecuted:false,applicationURLRead:false,applicationInteractions:0,sourceNativeRaw:[{kind:'placeholder-current-openings-invitation',...invitation,sourceUrl:LIFE,countryScopeUnresolved:true,legalHiringEmployerUnresolved:true,vacancyIdentityUnresolved:true,renderedCriteriaUnresolved:true}]}
  const jobs=discovery(audit,true)
  try{await options.onAudit?.(structuredClone(audit))}finally{options.signal?.throwIfAborted();io.signal.throwIfAborted()}
  return jobs
 }finally{io.close()}
}
