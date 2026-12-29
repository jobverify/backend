import {createHash}from 'node:crypto'
import {parse}from 'acorn'
import {activeHead,readNativeDocument,extractActiveDescription}from '../../scraper-support/utils/activeNativeHtml.js'

export const ENTRY_URL='https://ciinfotech.net/current-openings/'
export const ROOT_URL='https://ciinfotech.net/'
export const LISTING_URL='https://ciinfotech.net/apply-at-ci-infotech/'
export const ROLE_URL='https://ciinfotech.net/jobs/hiring-for-corporate-enterprise-sales-manager/'
export const CLIENT_URL='https://ciinfotech.net/wp-content/cache/wpo-minify/1795757489/assets/wpo-minify-footer-jobwp-front1792646789.min.js'
export const REVIEWED_JOBWP_CLIENT_URLS = Object.freeze([
  CLIENT_URL,
  'https://ciinfotech.net/wp-content/cache/wpo-minify/1798177840/assets/wpo-minify-footer-jobwp-front1792646789.min.js',
])
const CLIENT_SHA256='8c9376883b8fc60e040218b7808d936454d4b564f58d6c7aa397eecade4c2625'
const BRAND='C I INfo Tech',TITLE='Hiring for Corporate / Enterprise Sales Manager'
const requireProof=(ok,reason)=>{if(!ok)throw Error('CI Infotech current native contract: '+reason)}
const sha=body=>createHash('sha256').update(body).digest('hex')
const titles=new Map([[ENTRY_URL,`Page not found \u2013 ${BRAND}`],[ROOT_URL,BRAND],[LISTING_URL,`Apply at CI Infotech \u2013 ${BRAND}`],[ROLE_URL,`${TITLE} \u2013 ${BRAND}`]])

// These exact anonymous WordPress state fields and one application nonce were
// identified in the reviewed current HTML. Public token/site keys are not credentials.
export function retainedEntity({url,status,body,responseUrl}){
  const received=Buffer.from(body),issuedState=/(["']?(?:nonce|wp_searchnonce|wp_megamenunonce|wp_menuclicknonce|wp_templateclicknonce)["']?\s*[:=]\s*)(["'])[^"'\r\n]*\2/gi
  let stored=body.replace(issuedState,'$1"<redacted-issued-token>"')
  stored=stored.replace(/<input\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,tag=>
    /\bname\s*=\s*["']jobwp_apply_form_nonce_field["']/i.test(tag)
      ?tag.replace(/(\bvalue\s*=\s*)(["'])[^"']*\2/i,'$1"<redacted-issued-token>"'):tag)
  return{url,status,responseUrl,body:stored,receivedBodyBytes:received.length,receivedBodySHA256:sha(received),
    storedBodyBytes:Buffer.byteLength(stored),storedBodySHA256:sha(stored),receivedBodyStoredUnchanged:stored===body,
    issuedCredentialValuesRetained:false,retentionLimitation:'Exact identified anonymous inline/application state is opaque; original received hash/size retained. Native JSON-LD and criteria are unchanged.'}
}

export function publisher(page){
  const doc=readNativeDocument(page.body,{sourceRanges:true}),head=activeHead(page.body),heads=doc.nodes(n=>n.tag==='head')
  requireProof(titles.has(page.url)&&heads.length===1&&head.titles.length===1&&head.titles[0]===titles.get(page.url)
    &&doc.nodes(n=>n.tag==='title',heads[0]).length===1,'active publisher title/head changed')
  requireProof(!doc.nodes(n=>n.tag==='base'||n.tag==='meta'&&/refresh/i.test(n.attrs['http-equiv']??'')).length,'publisher navigation changed')
  const bodies=doc.nodes(n=>n.tag==='body');requireProof(bodies.length===1&&doc.text(bodies[0]).includes('© 2026-27 CI Infotech | All rights reserved.'),'active first-party brand changed')
  const canonicals=doc.nodes(n=>n.tag==='link'&&(n.attrs.rel??'').toLowerCase().split(/\s+/).includes('canonical'))
  requireProof(canonicals.length===(page.url===ENTRY_URL?0:1)&&canonicals.every(n=>n.attrs.href===page.url),'publisher canonical changed')
  const links=doc.nodes(n=>n.tag==='a'&&['Current Opportunities','Apply at CI Infotech'].includes(doc.text(n)))
  requireProof(links.length===3&&links.every(n=>n.attrs.href===LISTING_URL&&!Object.keys(n.attrs).some(k=>k.startsWith('on'))
    &&!Object.hasOwn(n.attrs,'disabled')&&n.attrs['aria-disabled']!=='true'),'active exact current opportunities handoff changed')
  requireProof(!doc.nodes(n=>n.tag==='fieldset'&&Object.hasOwn(n.attrs,'disabled')&&links.some(link=>doc.nodes(c=>c===link,n).length)).length,'recruitment handoff disabled')
  const headings=doc.nodes(n=>n.tag==='h1')
  if(page.url===ENTRY_URL)requireProof(headings.length===1&&doc.text(headings[0])==='Page Not Found','configured404 identity changed')
  if(page.url===LISTING_URL)requireProof(headings.length===1&&doc.text(headings[0])==='Apply at CI Infotech','active opportunities heading changed')
  return doc
}

export function listing(page){
  const doc=publisher(page),one=(nodes,reason)=>{requireProof(nodes.length===1,reason);return nodes[0]},cls=(n,c)=>doc.hasClass(n,c)
  const wrapper=one(doc.nodes(n=>cls(n,'jobwp-listing-parent-wrapper')),'listing wrapper changed')
  requireProof(doc.text(one(doc.nodes(n=>cls(n,'jobwp-total-jobs-found-total'),wrapper),'native total missing'))==='1 Jobs Found'
    &&doc.text(one(doc.nodes(n=>cls(n,'jobwp-total-jobs-found-per-page'),wrapper),'native displayed range missing'))==='Displayed Here: 1 - 1 Jobs'
    &&doc.nodes(n=>cls(n,'jobwp-item'),wrapper).length===1,'native listing count/range changed')
  const form=one(doc.nodes(n=>n.tag==='form'&&n.attrs.id==='jobwp-search-form',wrapper),'search form changed')
  requireProof(form.attrs.method?.toUpperCase()==='GET'&&form.attrs.action===LISTING_URL,'native search action/default scope changed')
  const fields=doc.nodes(n=>['input','select'].includes(n.tag)&&n.attrs.name,form)
  requireProof(fields.length===4&&new Set(fields.map(n=>n.attrs.name)).size===4,'native search field set changed')
  const title=one(fields.filter(n=>n.attrs.name==='jobwp_title_s'),'native title filter changed')
  requireProof(title.tag==='input'&&title.attrs.type==='text'&&title.attrs.value==='','native title default changed')
  for(const[name,label]of [['jobwp_category_s','All Job Category'],['jobwp_type_s','All Job Type'],['jobwp_location_s','All Job Location']]){
    const field=one(fields.filter(n=>n.attrs.name===name),'native default filter missing'),options=doc.nodes(n=>n.tag==='option',field),selected=options.filter(n=>Object.hasOwn(n.attrs,'selected'))
    requireProof(field.tag==='select'&&options.length&&options[0].attrs.value===''&&doc.text(options[0])===label
      &&(selected.length===0||selected.length===1&&selected[0]===options[0]),'native configured filter changed')
  }
  const pagination=one(doc.nodes(n=>cls(n,'jobwp-pagination'),wrapper),'pagination declaration changed')
  requireProof(!doc.nodes(n=>n.tag==='a',pagination).length&&!doc.text(pagination),'new native continuation needs review')
  const link=one(doc.nodes(n=>n.tag==='a'&&cls(n,'jobwp-job-title-a'),wrapper),'native role link changed')
  requireProof(link.attrs.href===ROLE_URL&&doc.text(link)===TITLE,'native role title/URL changed')
  const clients=doc.nodes(n=>n.tag==='script'&&n.attrs.src?.includes('jobwp-front'))
  requireProof(clients.length===1&&REVIEWED_JOBWP_CLIENT_URLS.includes(clients[0].attrs.src),'native whole client URL changed')
  return{nativeTitle:TITLE,nativeRoleUrl:link.attrs.href,nativeClientUrl:clients[0].attrs.src,observedNativeRoleCount:1}
}

export function client(page){
  requireProof(REVIEWED_JOBWP_CLIENT_URLS.includes(page.url)&&Buffer.byteLength(page.body)===3014&&sha(page.body)===CLIENT_SHA256,'whole current native client changed')
  const tree=parse(page.body,{ecmaVersion:'latest',sourceType:'script'}),call=tree.body[0]?.expression;let count=0
  const walk=n=>{if(!n||typeof n!=='object')return;if(n.type)count++;for(const value of Object.values(n)){if(Array.isArray(value))for(const child of value)walk(child);else if(value&&typeof value==='object')walk(value)}}
  walk(tree)
  requireProof(tree.body.length===1&&call?.type==='CallExpression'&&call.callee.type==='FunctionExpression'
    &&call.callee.params.map(n=>n.name).join(',')==='window,$'&&call.arguments.map(n=>n.name).join(',')==='window,jQuery'&&count===565,'whole native client programme binding changed')
  return{url:CLIENT_URL,bytes:3014,sha256:CLIENT_SHA256,wholeASTNodes:count,publisherCodeExecuted:false,
    observedProgramme:'URL layout selection, application modal and form validation/submission; no listing read request. No programme is executed and no application authority is granted.'}
}

const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)
  &&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value
export function role(page){
  const doc=readNativeDocument(page.body,{sourceRanges:true}),models=[],failures=[]
  for(const script of doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')){
    try{models.push(JSON.parse(script.raw))}catch{failures.push('Native JSON-LD is invalid')}
  }
  const jobs=models.filter(m=>m?.['@type']==='JobPosting'),model=jobs.length===1?jobs[0]:null
  const areas=doc.nodes(n=>doc.hasClass(n,'jobwp-single-area')),area=areas.length===1?areas[0]:null
  const record={recordKind:'native-jobposting-observation',sourceUrl:page.url,nativeJobPosting:model??models,
    nativeJobId:model?.identifier?.value??null,nativeTitle:model?.title??null,nativeHiringOrganization:model?.hiringOrganization??null,
    nativeLocationRaw:model?.jobLocation??null,nativeDatePosted:model?.datePosted??null,nativeValidThrough:model?.validThrough??null,
    fullRoleCriteria:model?.description??null,nativeRoleCriteriaHTML:area&&Number.isInteger(area.sourceCloseStart)?page.body.slice(area.sourceOpenEnd,area.sourceCloseStart):null,
    nativeRoleCriteriaText:area?doc.text(area):null,country:null,canonicalCountry:null,canonicalCity:null,legalHiringEmployer:null,jobId:null,
    applyUrl:null,applicationUrl:null,sourceCountryUnresolved:true,sourceEmployerUnresolved:true,sourceScopeComplete:false,
    sourceListingComplete:false,lifecycleCleanupAllowed:false,nativeIdentityBound:false,identityFailures:failures}
  const check=(ok,reason)=>{if(!ok)failures.push(reason)}
  try{publisher(page)}catch(error){failures.push(error.message)}
  check(jobs.length===1,'Unique native JobPosting missing')
  if(model){
    const headings=doc.nodes(n=>doc.hasClass(n,'jobwp-job-title')),bodies=doc.nodes(n=>n.tag==='body')
    check(page.url===ROLE_URL&&model.identifier?.name==='JobWP'&&model.identifier?.value==='jobwp-12002'
      &&bodies.length===1&&(bodies[0].attrs.class??'').split(/\s+/).includes('postid-12002'),'Native post identity changed')
    check(model.title===TITLE&&headings.length===1&&doc.text(headings[0])===TITLE,'Native role title changed')
    check(model.hiringOrganization?.name===BRAND&&model.hiringOrganization?.sameAs==='https://ciinfotech.net','Native publisher employer literal changed; legal employer remains unqualified')
    const prose=extractActiveDescription(model.description)
    check(typeof model.description==='string'&&prose?.length>=100&&area&&doc.text(area).includes(prose),'Native full criteria/visible role binding changed')
    check(validDate(model.datePosted)&&model.datePosted<=new Date().toISOString().slice(0,10),'Native publication calendar changed')
    const close=model.validThrough
    check(typeof close==='string'&&/^\d{4}-\d{2}-\d{2}T00:00:00\+00:00$/.test(close)&&validDate(close.slice(0,10))
      &&model.datePosted<=close.slice(0,10),'Native closing calendar changed')
  }
  record.nativeIdentityBound=failures.length===0
  return record
}
