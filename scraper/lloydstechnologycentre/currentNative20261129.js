import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {readNativeDocument,decodeNativeEntities} from '../../scraper-support/utils/activeNativeHtml.js'
import {nativeCountryName,nativeDate,plainNativeHTML} from '../../scraper-support/shared/nativeJobPosting.js'

export const CORPORATE_DETAILS_URL='https://lloydstechnologycentre.com/corporate-details'
export const LEGAL_EMPLOYER='Lloyds Offshore Global Services Private Limited'
export const NATIVE_BOARD='https://lbg.wd3.myworkdayjobs.com/Lloyds_Technology_Centre'
export const NATIVE_API='https://lbg.wd3.myworkdayjobs.com/wday/cxs/lbg/Lloyds_Technology_Centre'
export const VENDOR_URL='https://wd3.myworkday.com/wday/asset/uic-shared-vendors/shared-vendors.min.js'
export const CLIENT_URL='https://wd3.myworkdaycdn.com/wday/asset/candidate-experience-jobs/cx-jobs.min.js'
const sha=value=>createHash('sha256').update(value).digest('hex')
const text=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():''
const need=(condition,message)=>{if(!condition)throw Object.assign(Error('Lloyds current native contract: '+message),{
 code:'LLOYDS_NATIVE_CONTRACT',failureKind:'parser_or_contract_error',source:'lloydstechnologycentre',sourceScopeComplete:false,lifecycleCleanupAllowed:false})}
const walk=(root,visit)=>{const stack=[root];while(stack.length){const node=stack.pop();if(!node||typeof node!=='object'||typeof node.type!=='string')continue;visit(node)
 for(const value of Object.values(node)){if(Array.isArray(value)){for(const child of value)if(child&&typeof child==='object')stack.push(child)}else if(value&&typeof value==='object')stack.push(value)}
}}

// The whole current publisher tuple was independently bound from this source's
// corporate handoff, shell, complete clients and anonymous native read graph.
// Credential literal bytes alone vary; the publisher programme remains data.
export function readCurrentNativeShell(html){
 need(typeof html==='string'&&html.length<30000,'unreviewed current Workday shell')
 const tokens=[...html.matchAll(/(\btoken\s*:\s*)"([^"\r\n]*)"/g)]
 need(tokens.length===1&&tokens[0][2].length>0&&tokens[0][2].length<8192,'missing unique anonymous native token')
 const canonical=html.replace(/(\btoken\s*:\s*)"[^"\r\n]*"/g,'$1"<opaque-credential>"')
 need(sha(canonical)==='db00055d73d4af5ede717b9d646627d47869b7be8784acea6b52b9de12c740c5','unreviewed whole current publisher shell programme')
 return {token:tokens[0][2],locale:'en-US',vendorURL:VENDOR_URL,clientURL:CLIENT_URL}
}

let reviewedAST=false
export function verifyCurrentNativeClients(vendor,client){
 need(typeof vendor==='string'&&typeof client==='string'&&vendor.length<1000000&&client.length<4000000,'current client body bounds')
 need(sha(vendor)==='4836ba2d8db03bc1a83fd7c7c62708f937521ee99952ad1a06241d9d708abf16'
  &&sha(client)==='61ea8df300b7cb9454684593dc488704696822494e917e9cc1e97c5bb95a3f59','unreviewed whole current public client programme')
 if(reviewedAST)return
 const selected=new Map(),ids=new Set([20021,50868,94572,32607,84788,29412,87336,61267]);let nodes=0
 for(const source of [vendor,client])walk(parse(source,{ecmaVersion:'latest',sourceType:'script'}),node=>{
  need(++nodes<=1100000,'current whole client AST bound')
  if(source===client&&node.type==='Property'&&node.key?.type==='Literal'&&ids.has(node.key.value)
   &&['ArrowFunctionExpression','FunctionExpression'].includes(node.value?.type)){
   need(!selected.has(node.key.value),'ambiguous current native request module');selected.set(node.key.value,source.slice(node.value.start,node.value.end))
  }
 })
 need(nodes===1008935&&selected.size===ids.size,'incomplete current whole programme proof')
 const contains=(id,parts)=>parts.every(part=>selected.get(id).includes(part))
 need(contains(20021,['/wday/cxs/${workday.tenant}/${s}/jobs','JSON.stringify(d)','method:"POST"'])
  &&contains(50868,['offset:t=0','jobPostings','total','appliedFacets'])
  &&contains(32607,['X-CALYPSO-CSRF-TOKEN','window.workday.token','/approot','method:"GET"'])
  &&contains(84788,['job posting/fetch','jobPostingInfo','hiringOrganization','"job".concat("/",r)'])
  &&contains(29412,['siteId:i,tenant:l','parsedJsonResponse','o().workday'])
  &&contains(87336,['/wday/cxs/${e}','method:"GET"'])
  &&contains(61267,['externalPath','Job Posting Description','R.jobDescription']), 'changed native listing/read/consumer binding')
 reviewedAST=true
}

export function verifyNativeLegalEmployer(careersHTML,legalHTML){
 const careers=readNativeDocument(careersHTML),legal=readNativeDocument(legalHTML)
 need(careers.nodes(node=>node.tag==='a'&&node.attrs.href===CORPORATE_DETAILS_URL).length===1,'missing unique first-party corporate legal declaration')
 need(legal.nodes(node=>node.tag==='title').map(node=>text(decodeNativeEntities(node.raw||''))).join('')==='Lloyds Technology Centre | Corporate Details'
  &&legal.nodes(node=>node.tag==='h1'&&text(legal.text(node))==='Corporate Details').length===1
  &&legal.nodes(node=>node.tag==='h2'&&text(legal.text(node))===LEGAL_EMPLOYER).length===1
  &&legal.nodes(node=>node.tag==='a'&&node.attrs.href===NATIVE_BOARD).length>=1,'unqualified current legal employer declaration')
 return LEGAL_EMPLOYER
}

export function verifyNativeConfiguration(payload){
 need(payload&&typeof payload==='object'&&!Array.isArray(payload)
  &&!['appliedFacets','defaultFilters','filters','searchText'].some(key=>Object.hasOwn(payload,key))
  &&payload.featureFlags?.hideSearchForJobs===false
  &&Array.isArray(payload.facets)&&JSON.stringify(payload.facets)===JSON.stringify(['jobFamilyGroup','locations','workerSubType','timeType','startDate']), 'unreviewed native search filters or configuration')
 // tenantDefaultCountry configures forms; it never establishes a role country.
}

export function nativeListingIdentity(posting){
 need(posting&&typeof posting==='object'&&!Array.isArray(posting),'invalid native listing row')
 const title=text(posting.title),location=text(posting.locationsText),path=posting.externalPath
 const identifiers=Array.isArray(posting.bulletFields)?posting.bulletFields.filter(value=>typeof value==='string'&&/^\d+$/.test(value)):[]
 need(title&&title.length<=400&&location&&location.length<=800&&identifiers.length===1
  &&typeof path==='string'&&/^\/job\/[^/?#]+\/[^/?#]+$/.test(path)&&!/(?:\\|%2f|%5c|\.\.)/i.test(path),'unqualified native listing identity')
 const id=identifiers[0],postingID=path.split('/').at(-1)
 need(new RegExp('_'+id+'(?:-\\d+)?$').test(postingID),'native listing requisition/path mismatch')
 return {id,title,location,path,postingID,url:NATIVE_BOARD+path,apiURL:NATIVE_API+path}
}

export function verifyNativeListingPage(payload,{offset,limit,total,maxRoles}){
 need(payload&&payload.userAuthenticated===false&&Number.isSafeInteger(payload.total)&&payload.total>=0&&Array.isArray(payload.jobPostings),'unreviewed native inventory page')
 const reported=total??payload.total
 need(reported>0&&reported<=maxRoles,'native inventory is empty or exceeds the qualified read bound')
 need((offset===0||payload.total===0||payload.total===reported)
  &&payload.jobPostings.length===Math.min(limit,reported-offset),'incomplete or changed native inventory count')
 return reported
}

export function qualifyNativeRole(posting,payload){
 const identity=nativeListingIdentity(posting),info=payload?.jobPostingInfo
 need(payload&&payload.userAuthenticated===false&&info&&typeof info==='object'&&!Array.isArray(info),'missing anonymous current native role')
 need(/^[a-f\d]{32}$/i.test(info.id||'')&&info.jobReqId===identity.id&&info.jobPostingId===identity.postingID
  &&info.jobPostingSiteId==='Lloyds_Technology_Centre'&&text(info.title)===identity.title
  &&info.externalUrl===identity.url,'native role/requisition/site/title/URL identity changed')
 need(info.posted===true&&info.canApply===true,'native role availability is unqualified')
 need(payload.hiringOrganization?.name===LEGAL_EMPLOYER,'native legal employer does not match the current first-party declaration')
 const requisition=info.jobRequisitionLocation
 need(text(info.location)===identity.location&&text(requisition?.descriptor)===identity.location
  &&(info.additionalLocations===undefined||Array.isArray(info.additionalLocations)&&info.additionalLocations.length===0),'native placement country scope is unresolved')
 const countryLabels=value=>typeof value==='string'?[value]:[value?.descriptor,value?.alpha2Code].filter(label=>typeof label==='string'&&label.trim())
 const primary=countryLabels(info.country),office=countryLabels(requisition?.country),countries=[...primary,...office].map(nativeCountryName)
 need(primary.length>0&&office.length>0&&countries.length>0&&countries.every(Boolean)&&new Set(countries).size===1,'missing, unknown or conflicting native country')
 need(countries[0]==='India','explicit native country is outside India')
 need(typeof info.jobDescription==='string'&&info.jobDescription.length<=300000&&plainNativeHTML(info.jobDescription).length>=100,'full native criteria unavailable')
 const posted=nativeDate(info.startDate,{required:true}),closing=nativeDate(info.endDate)
 need(!closing.iso||closing.iso>=posted.iso,'native closing calendar precedes publication')
 return {identity,info,country:'India',posted,closing,employer:payload.hiringOrganization,
  countryEvidence:{country:info.country,jobRequisitionLocation:requisition},description:info.jobDescription}
}
