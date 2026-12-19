import {createHash} from 'node:crypto'
import {activeHead,activeScripts,extractActiveDescription,readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralFlightRecords,resolveKulaJobDescriptions} from '../../scraper-support/utils/kulaFlight.js'

const CAREERS='https://www.cashfree.com/careers/',BOARD='https://careers.kula.ai/cashfree?jobs=true'
const COMPANY='Cashfree Payments India Private Limited'
export const CASHFREE_SALES='https://www.cashfree.com/contact-sales/?source-action=occ&action=Sign%20Up&button-id=TalktoUs_Hero'
export const CASHFREE_ROLE_RENDERER='https://careers-cdn.kula.ai/_next/static/chunks/7327-e7c0489aa3696b7c.js'
export const CASHFREE_ROLE_RENDERER_SHA256='1a8808c50a2845afcc7d172458aae3e8849a0558d737f1efa17549badf2478d7'
const roleRenderers=new Map([
 [CASHFREE_ROLE_RENDERER,CASHFREE_ROLE_RENDERER_SHA256],
 ['https://careers-cdn.kula.ai/_next/static/chunks/7327-3ff7fe7412d3bea6.js','eb2bad6a6a7f2e8e22f0de73f71bed29ff2d7657a7c950a31d7172e92eefc9c7'],
])
export const CASHFREE_CORPORATE_ANIMATION='https://www.cashfree.com/webflow-assets/js/cf-careers.223fc124ba.js'
export const CASHFREE_CORPORATE_ANIMATION_SHA256='223fc124ba243214fdad137a10c8fee93042c7c7a8aa0def50189d4e2683fe90'
const reviewedAnimation=node=>node.attrs.src===CASHFREE_CORPORATE_ANIMATION
 &&node.attrs.integrity==='sha384-7emwjYLz/QYt901NnOLEfQQUHw88MuG24teebiXyXWByiOv4EfRBNQjRyGtdRYDE'
 &&node.attrs.crossorigin==='anonymous'&&Object.hasOwn(node.attrs,'defer')
const check=(ok,message)=>{if(!ok)throw Object.assign(Error('Cashfree configured scope: '+message),{failureKind:'parser_or_contract_error',abortRetries:true})}
const canonical=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item)
const recruiting=/(?:careers?|jobs?|vacanc|openings?|open[-_ /]?(?:roles?|positions?)|apply|recruit|greenhouse|lever\.co|workable|workday|ashbyhq|bamboohr|recruitee|smartrecruiters|zohorecruit)/i
const corporateProgramSha256='4ce78acddedd92f93decede0ba7f6589cdce68648573c6481f16a39c4b739e1e'
const kulaAsset=url=>url.origin==='https://careers-cdn.kula.ai'&&/^\/_next\/static\/(?:chunks|css|media)\//.test(url.pathname)
 ||url.origin==='https://assets.kula.ai'&&/^\/images\/career\//.test(url.pathname)
// A Careers referral tag on the merchant signup CTA does not declare a jobs
// destination. Keep actual route/fragment and non-tracking query declarations.
const recruitmentTarget=url=>recruiting.test(url.origin+url.pathname+url.hash)
 ||[...url.searchParams].some(([key,value])=>!['source-action','button-id'].includes(key)&&!/^utm_/i.test(key)&&recruiting.test(key+' '+value))

export function corporateRoleDeclarations(reviewedProgram){
 const roles=[...reviewedProgram.matchAll(/^\s*\[(\d+), \d+, '([^']+)', \d+(?:, \d+)?\],/gm)].map(match=>({id:Number(match[1]),title:match[2],url:'https://careers.kula.ai/cashfree/'+match[1]+'-'+match[2].toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'?jobs=true'}))
 check(roles.length>0&&new Set(roles.map(row=>row.id)).size===roles.length,'Corporate role identities missing or repeated')
 return roles
}

// Read only current active navigation. The reviewed authored role program is
// pinned separately; unrelated payment/chat functionality is not a job board.
export function reviewCashfreeNavigation(html,pageUrl,roleUrls=[]){
 const doc=readNativeDocument(html),allowed=new Set([CAREERS,CAREERS.slice(0,-1),BOARD,'https://careers.kula.ai/cashfree','mailto:careers@cashfree.com',...roleUrls]),found=new Set()
 if(pageUrl===CAREERS){allowed.add(CASHFREE_SALES);if(doc.nodes(node=>node.attrs.id==='open-positions').length===1)allowed.add(CAREERS+'#open-positions')}
 let frames=0
 const visit=node=>{
  if(node.activeFrame){check(pageUrl===CAREERS&&++frames<=1&&node.attrs.src===BOARD&&!Object.hasOwn(node.attrs,'srcdoc'),'Additional frame or srcdoc recruiting handoff');return}
  if(node.inert)return
  check(!['base','embed','object'].includes(node.tag),'Unreviewed recruiting document navigation')
  check(!(node.tag==='meta'&&/refresh/i.test(node.attrs['http-equiv']??'')),'Unreviewed recruiting refresh navigation')
  const label=doc.text(node),relevantLabel=['a','button','form'].includes(node.tag)&&recruiting.test(label)
  check(!(relevantLabel&&Object.keys(node.attrs).some(key=>/^on/i.test(key))),'Unreviewed recruiting event navigation')
  for(const key of['href','action','formaction']){
   const raw=node.attrs[key];if(!raw||node.tag==='link'&&!['canonical','alternate'].includes(node.attrs.rel))continue
   if(raw.startsWith('#')&&!recruiting.test(raw)&&!relevantLabel)continue
   let target;try{target=new URL(raw,pageUrl)}catch{check(!recruiting.test(raw)&&!relevantLabel,'Malformed recruitment navigation');continue}
   if(!recruitmentTarget(target)&&!relevantLabel)continue
   check(allowed.has(target.href),'Additional recruitment navigation: '+target.href);found.add(target.href)
  }
  for(const child of node.children??[])if(typeof child!=='string')visit(child)
 }
 for(const root of doc.nodes(node=>node.tag==='root'))visit(root)
 for(const node of doc.nodes(node=>node.tag==='script'&&node.attrs.src)){
  const url=new URL(node.attrs.src,pageUrl)
  check(!recruitmentTarget(url)||kulaAsset(url)||pageUrl===CAREERS&&reviewedAnimation(node),'Additional recruitment script navigation: '+url.href)
 }
 for(const script of activeScripts(html)){
  if(pageUrl===CAREERS&&createHash('sha256').update(script).digest('hex')===corporateProgramSha256)continue
  for(const match of script.matchAll(/https?:[^\s"'<>\\]+/g)){
   let url;try{url=new URL(match[0],pageUrl)}catch{continue}
   check(!recruitmentTarget(url)||allowed.has(url.href)||kulaAsset(url),'Additional inline recruitment navigation: '+url.href)
  }
 }
 return[...found].sort()
}

export function reviewCashfreeSales(html){
 const doc=readNativeDocument(html),headings=doc.nodes(node=>/^h[1-3]$/.test(node.tag)).map(node=>doc.text(node)),forms=doc.nodes(node=>node.tag==='form')
 check(headings.includes('Contact Sales')&&forms.length===1,'Declared non-recruiting sales page identity changed')
 const text=doc.text(forms[0])
 check(text.includes('Registered business email ID')&&text.includes('How would you use Cashfree Payments for your business'),'Declared destination is no longer the reviewed business sales form')
 check(!doc.nodes(node=>['a','button','form'].includes(node.tag)&&recruiting.test(doc.text(node)+' '+[node.attrs.href,node.attrs.action,node.attrs.formaction].filter(Boolean).join(' '))).length,'Sales destination declares a recruiting handoff')
 check(!activeScripts(html).some(raw=>/"@type"\s*:\s*"JobPosting"|careers\.kula\.ai|boards\.greenhouse|jobs\.lever|ashbyhq|workdayjobs/i.test(raw)),'Sales destination declares another vacancy inventory')
 return{url:CASHFREE_SALES,status:'publisher-mislabeled-sales-link',inventory:false,heading:'Contact Sales'}
}

// This detail response contains one React stream lifecycle pair (b:X / b:C).
// Remove only a complete X/C control pair at real record boundaries. In
// particular, do not strip matching description text or discard duplicate
// model/text records; the shared strict literal decoder still owns those.
function detailFrames(html){
 const chunks=[]
 for(const script of activeScripts(html)){
  if(!script.trim().startsWith('self.__next_f.push('))continue
  const match=script.trim().match(/^self\.__next_f\.push\(([\s\S]*)\);?$/)
  check(match,'Malformed role Flight frame');let frame
  try{frame=JSON.parse(match[1])}catch{check(false,'Role Flight frame is not a JSON literal')}
  check(Array.isArray(frame),'Invalid role Flight frame')
  if(frame[0]===1){check(frame.length===2&&typeof frame[1]==='string','Invalid role text frame');chunks.push(frame[1])}
 }
 check(chunks.length>0,'Missing role Flight data')
 const bytes=Buffer.from(chunks.join('')),parts=[],controls=new Map(),modelIds=new Set();let offset=0
 check(bytes.length<=2_000_000,'Oversized role Flight data')
 while(offset<bytes.length){
  const start=offset
  if(bytes[offset]===10){parts.push(bytes.subarray(offset,++offset));continue}
  const colon=bytes.indexOf(58,offset);check(colon>=0,'Incomplete role record header')
  const id=bytes.subarray(offset,colon).toString();check(/^[0-9a-f]*$/i.test(id),'Malformed role record identity');offset=colon+1
  if(bytes[offset]===84){
   const comma=bytes.indexOf(44,offset),hex=bytes.subarray(offset+1,comma).toString();check(comma>=0&&/^[0-9a-f]+$/i.test(hex),'Malformed role text length')
   const length=Number.parseInt(hex,16);check(Number.isSafeInteger(length)&&length>=0&&comma+1+length<=bytes.length,'Truncated role text')
   modelIds.add(id);offset=comma+1+length;parts.push(bytes.subarray(start,offset));continue
  }
  const newline=bytes.indexOf(10,offset),end=newline<0?bytes.length:newline,raw=bytes.subarray(offset,end).toString();offset=end+(newline<0?0:1)
  if(raw==='X'||raw==='C'){
   check(id,'Missing stream control identity');const prior=controls.get(id)
   check(raw==='X'?!prior:prior==='X','Unreviewed role stream lifecycle');controls.set(id,raw)
  }else{modelIds.add(id);parts.push(bytes.subarray(start,offset))}
 }
 check([...controls.values()].every(value=>value==='C'),'Incomplete role stream lifecycle')
 check([...controls.keys()].every(id=>!modelIds.has(id)),'Stream control and model identity conflict')
 return'<script>self.__next_f.push('+JSON.stringify([1,Buffer.concat(parts).toString('utf8')]).replaceAll('<','\\u003c')+')</script>'
}

export function readCashfreeLinkedRole(page,role){
 const html=page.html,doc=readNativeDocument(html),head=activeHead(html)
 const frames=detailFrames(html),records=readLiteralFlightRecords(frames),root=records.get('0')?.value,url=new URL(role.url)
 check(root?.c?.length===3&&root.c[0]===''&&root.c[1]==='cashfree'&&root.c[2]===url.pathname.split('/').at(-1)+url.search,'Role Flight route identity changed')
 if(page.status===404){
  check(head.titles.length===1&&head.titles[0]==='Page not found'&&doc.nodes(node=>node.tag==='html'&&node.attrs.id==='__next_error__').length===1
   &&head.metas.some(meta=>meta.name==='application-name'&&meta.content===COMPANY)&&head.metas.some(meta=>meta.property==='og:site_name'&&meta.content===COMPANY),'Unqualified missing-role response')
  const errors=[]
  walkActiveFlight(root.f,records,()=>{},record=>{if(record.raw.startsWith('E')){let error;try{error=JSON.parse(record.raw.slice(1))}catch{check(false,'Malformed missing-role error')};errors.push(error)}})
  check(errors.length===1&&errors[0].digest==='NEXT_HTTP_ERROR_FALLBACK;404','Missing active own-role HTTP 404 error')
  return{id:String(role.id),url:role.url,status:'not-found',model:canonical({status:404,title:head.titles[0],employer:COMPANY,route:root.c,error:errors[0]})}
 }
 const components=[]
 walkActiveFlight(root.f,records,value=>{
  if(Array.isArray(value)&&value[0]==='$'&&typeof value[1]==='string'){
   const id=value[1].match(/^\$L([0-9a-f]+)$/i)?.[1],record=records.get(id)
   if(record?.raw.startsWith('I[')){
    const binding=JSON.parse(record.raw.slice(1))
    if(binding[2]==='JobDetailsContainer')components.push({props:value[3],binding})
   }
  }
 });check(components.length===1,'Missing or repeated active JobDetailsContainer binding')
 const {props,binding}=components[0],h1=doc.nodes(node=>node.tag==='h1'),canonicalLinks=doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical')
 check(h1.length===1&&doc.text(h1[0])===role.title,'Visible same-role title missing or conflicting')
 check(head.titles.length===1&&head.titles[0]===role.title+' | '+COMPANY+' Careers'&&canonicalLinks.length===1&&canonicalLinks[0].attrs.href===url.origin+url.pathname,'Own-role canonical/employer identity differs')
 check(props?.site?.company_name===COMPANY&&props.site.account_display_name==='Cashfree Payments'&&props.site.company_website==='https://www.cashfree.com/'&&props.site.state==='enabled','Own-role employer/site identity differs')
 check(props.isPreview===false&&typeof props.listed==='boolean','Missing public role publication state')
 const renderers=[...roleRenderers.keys()].filter(renderer=>binding[1].includes(new URL(renderer).pathname.replace(/^\/_next\//,''))&&doc.nodes(node=>node.tag==='script'&&node.attrs.src===renderer).length===1)
 check(binding[0]===1407&&renderers.length===1,'Own-role renderer binding changed')
 const renderer=renderers[0]
 const descriptionHTML=resolveKulaJobDescriptions(frames,[{ats_job:{job_description:props.job_description}}])[0].ats_job.job_description,description=extractActiveDescription(descriptionHTML)
 check(description?.length>=300&&extractActiveDescription(html)?.includes(description),'Full own-role criteria are not visible or complete')
 check(Array.isArray(props.offices)&&props.offices.length>0&&props.offices.every(office=>office.country_code==='IN'&&office.country==='India'&&typeof office.location==='string'&&office.location.endsWith(', India')),'Own-role explicit country proof missing or conflicting')
 check(props.listed===false,'Corporate-only role is listed; native board membership remains unresolved')
 check(!doc.nodes(node=>['a','button','form'].includes(node.tag)&&/apply|application form/i.test(doc.text(node)+' '+[node.attrs.href,node.attrs.action].filter(Boolean).join(' '))).length,'Unlisted role still declares an active application route')
 reviewCashfreeNavigation(html,role.url,[role.url,url.origin+url.pathname])
 return{id:String(role.id),url:role.url,status:'unlisted-application-disabled',listed:false,applicationAvailable:false,explicitlyClosed:false,renderer,
  model:canonical({title:role.title,canonical:url.origin+url.pathname,props:{...props,job_description:descriptionHTML},description})}
}

function walkActiveFlight(value,records,onValue,onRecord=()=>{}){
 const visited=new Set(),stack=new Set()
 const walk=item=>{
  if(typeof item==='string'){
   const match=item.match(/^\$(?:L)?([0-9a-f]+)$/i);if(!match)return
   const id=match[1];check(!stack.has(id),'Cyclic active role model');if(visited.has(id))return
   const record=records.get(id);if(!record)return
   visited.add(id);onRecord(record);if(!record.value)return
   stack.add(id);walk(record.value);stack.delete(id);return
  }
  if(!item||typeof item!=='object')return
  onValue(item)
  for(const[key,child]of Object.entries(item))if(!['notFound','error','errorStyles','errorScripts','forbidden','unauthorized','fallback'].includes(key))walk(child)
 }
 walk(value)
}

export function qualifyCashfreeRenderer(body,url=CASHFREE_ROLE_RENDERER){
 const expected=roleRenderers.get(url)
 check(expected&&createHash('sha256').update(body).digest('hex')===expected,'Declared role renderer bytes changed; listed-state meaning requires review')
 // Reviewed module1407: listed h controls initial apply selection, Application
 // form tab, Apply button and application panel. No code is executed here.
 // The 2026-12-18 module1407 adds consentRuleApplicable propagation only
 // inside the listed-true application subtree. The three listed guards and
 // initial tab selection still exclude every application control when false.
 return{url,sha256:expected,listedFalseDisablesApplication:true}
}
