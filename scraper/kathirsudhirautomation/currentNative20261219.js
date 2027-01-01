import {readFileSync} from 'node:fs'
import {isDeepStrictEqual as same} from 'node:util'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {createCurrentReader,need,sha} from './currentRead20261219.js'
const profile=JSON.parse(readFileSync(new URL('./reviewedNative20261219.json',import.meta.url)))
const SOURCE='kathirsudhirautomation',clone=value=>structuredClone(value)
const one=(items,label)=>{need(items.length===1,'missing or ambiguous '+label);return items[0]}
const reviewedDeferredProgrammes = new Map([
  ['https://www.kathirsudhirautomation.com/', [
    'https://www.kathirsudhirautomation.com/wp-content/litespeed/js/ecaf12e23d14090640b6c2f03b16366a.js?ver=15c45',
    'https://www.kathirsudhirautomation.com/wp-content/litespeed/js/2ffae619879637484cde022c704925ef.js?ver=e0cfb',
  ]],
  ['https://www.kathirsudhirautomation.com/career', [
    'https://www.kathirsudhirautomation.com/wp-content/litespeed/js/4a7661eabba51ddb3be1ebbb04d4cfe5.js?ver=15c45',
    'https://www.kathirsudhirautomation.com/wp-content/litespeed/js/02ea74db1093bda52535385efb7b0e42.js?ver=e0cfb',
  ]],
])
function literal(node,depth=0){
 need(node&&depth<=64,'invalid literal nesting')
 if(node.type==='Literal'){need(node.value===null||['string','number','boolean'].includes(typeof node.value),'unsupported literal value');return node.value}
 if(node.type==='ArrayExpression'){need(node.elements.every(Boolean),'sparse native literal');return node.elements.map(item=>literal(item,depth+1))}
 need(node.type==='ObjectExpression','native model must contain literal data only');const result={},keys=new Set()
 for(const property of node.properties){
  need(property.type==='Property'&&property.kind==='init'&&!property.computed&&!property.method&&!property.shorthand,'executable native literal property')
  const key=property.key.type==='Identifier'?property.key.name:property.key.value
  need(typeof key==='string'&&!keys.has(key),'duplicate or unsupported native literal key');keys.add(key)
  Object.defineProperty(result,key,{value:literal(property.value,depth+1),enumerable:true,configurable:true,writable:true})
 }return result
}
function declaredProgrammesMatch(actual,expected){
 if(actual.length!==expected.length)return false
 return actual.every((item,index)=>{
  const selected=expected[index]
  if(same(item,selected))return true
  // This unacquired deferred programme remains unqualified. Only its observed
  // opaque version literal may vary; full declarations stay in both cohorts.
  const path=selected['data-src']?.match(/^(https:\/\/www\.kathirsudhirautomation\.com\/wp-content\/litespeed\/js\/[a-f0-9]{32}\.js)\?ver=[a-f0-9]{5}$/)?.[1]
  const prefix=path+'?ver=',current=item['data-src']
  return Boolean(path&&selected.type==='litespeed/javascript'&&selected['data-optimized']==='1'&&typeof current==='string'&&current.startsWith(prefix)&&/^[a-f0-9]{5}$/.test(current.slice(prefix.length))&&same({...item,'data-src':selected['data-src']},selected))
 })
}
function reviewedProgrammesMatch(actual, document) {
  const original = document.scriptDeclarations
  if (declaredProgrammesMatch(actual, original)) return true
  return (reviewedDeferredProgrammes.get(document.url) ?? []).some(url => {
    const current = original.map(attributes => attributes.type === 'litespeed/javascript' && attributes['data-optimized'] === '1'
      ? { ...attributes, 'data-src': url }
      : attributes)
    return declaredProgrammesMatch(actual, current)
  })
}
function reviewedCareerAncestry(actual, original) {
  if (same(actual, original)) return true
  // The two reviewed Astra updates change only the WordPress body class.
  return ['4.14.6', '4.14.7'].some(version => same(actual,
    original.map((entry, index) => index === 2 && entry.tag === 'body'
      ? { ...entry, attrs: { ...entry.attrs, class: entry.attrs.class.replace(' astra-4.14.5 ', ' astra-' + version + ' ') } }
      : entry)))
}
function readPublication(html,index){
 const doc=readNativeDocument(html,{sourceRanges:true}),root=one(doc.nodes(node=>node.tag==='root'),'document root'),parents=new Map(),all=[]
 const visit=(node,parent)=>{parents.set(node,parent);all.push(node);for(const child of node.children)if(typeof child!=='string')visit(child,node)};visit(root,null)
 const chain=node=>{const result=[];while(node){result.unshift({tag:node.tag,attrs:node.attrs});node=parents.get(node)}return result}
 need(!all.some(node=>node.tag==='base'),'unreviewed document base')
 const selected=profile.documents[index],titles=doc.nodes(node=>node.tag==='title'&&node.sourceNamespace==='html').map(node=>node.raw)
 const canonicals=doc.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical').map(node=>node.attrs)
 const scriptDeclarations=doc.nodes(node=>node.tag==='script'&&(node.attrs.src||node.attrs['data-src'])).map(node=>node.attrs)
 need(same(titles,selected.titles)&&same(canonicals,selected.canonicals),'current native document identity changed')
 need(reviewedProgrammesMatch(scriptDeclarations,selected),'current native programme declarations changed')
 const handoffs=doc.nodes(node=>node.tag==='a'&&node.attrs.href===profile.documents[1].url&&doc.text(node)==='Career')
 need(handoffs.length>0,'current first-party career declaration missing')
 const model={url:selected.url,titles,canonicals,scriptDeclarations,handoffs:handoffs.map(node=>({attrs:node.attrs,text:doc.text(node),ancestry:chain(node)})),scope:profile.scope}
 if(index!==1)return model
 const scripts=doc.nodes(node=>node.tag==='script'&&/const\s+jobs\s*=/.test(node.raw??'')),script=one(scripts,'literal jobs programme')
 need(same(script.attrs,profile.programme.attrs)&&reviewedCareerAncestry(chain(script),profile.programme.ancestry),'selected deferred programme context changed')
 need(Buffer.byteLength(script.raw)===profile.programme.bytes&&sha(script.raw)===profile.programme.sha256,'whole declared jobs programme changed')
 const ast=parse(script.raw,{ecmaVersion:'latest'}),first=ast.body[0]
 need(first?.type==='VariableDeclaration'&&first.kind==='const'&&first.declarations.length===1&&first.declarations[0].id.name==='jobs','native jobs binding changed')
 const rows=literal(first.declarations[0].init)
 need(Array.isArray(rows)&&rows.length===8&&same(rows,profile.programme.literalRows),'complete literal role data changed')
 const assignment=one(ast.body.filter(node=>node.type==='ExpressionStatement'&&node.expression.type==='AssignmentExpression'&&node.expression.left.type==='MemberExpression'&&node.expression.left.object.name==='internCard'&&node.expression.left.property.name==='innerHTML'),'internship signal')
 const template=assignment.expression.right;need(template.type==='TemplateLiteral'&&template.expressions.length===0,'internship signal must be literal')
 const internshipHTML=template.quasis[0].value.cooked;need(internshipHTML===profile.programme.internshipHTML,'complete internship signal changed')
 const list=one(doc.nodes(node=>node.attrs.id==='jobList'),'declared job target'),rawJobList=html.slice(list.sourceStart,list.sourceEnd)
 need(same(list.attrs,profile.jobList.attrs)&&reviewedCareerAncestry(chain(list),profile.jobList.ancestry)&&rawJobList===profile.jobList.raw,'native programme target context changed')
 return{...model,rows,internshipHTML,rawProgramme:script.raw,programmeAttributes:clone(script.attrs),programmeAncestry:chain(script),rawJobList,jobListAncestry:chain(list),browserActivationQualified:false}
}
export async function runCurrentKathir(context){
 const{options,caller}=context
 need(!options.fetchPage&&!options.fetchText&&!options.fetchBrowserText&&!options.fetchProtocolTolerantText&&!options.probeUrl&&!options.fetchJson,'current route requires full Response receipts; mixed/text-only hooks unsupported')
 need(options.fetchImpl===undefined||typeof options.fetchImpl==='function','full Response transport required')
 need(options.onAudit===undefined||typeof options.onAudit==='function','invalid audit observer');need(options.onRecords===undefined||typeof options.onRecords==='function','invalid record observer')
 const reader=createCurrentReader(context,new Set(profile.documents.map(item=>item.url)))
 const audit={source:SOURCE,startedAt:new Date().toISOString(),recordKind:'mixed',sourceScopeComplete:false,companyGlobalTotal:null,companyIndiaTotal:null,sourceBrowserPublicationComplete:false,sourceApplicationQualificationComplete:false,
  lifecycleCleanupAllowed:false,publisherProgrammesExecuted:false,sourceEvidenceScope:profile.scope,rawPages:reader.receipts,observations:[],limits:clone(reader.limits)}
 let success=false
 try{
  reader.check();let observedAt
  try{observedAt=typeof options.now==='function'?options.now():options.now??new Date().toISOString()}finally{reader.check()}
  need(typeof observedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(observedAt)&&new Date(observedAt).toISOString()===observedAt,'invalid observation clock')
  const acquire=async()=>{const documents=[];for(const[index,item]of profile.documents.entries()){const page=await reader.read(item.url,index===0?'corporate':'html');reader.check();documents.push(readPublication(page.text,index));reader.check()}return{documents}}
  audit.opening=await acquire();reader.beginClosing();audit.closing=await acquire();need(same(audit.opening,audit.closing),'complete selected opening/closing publication changed')
  audit.observations=audit.opening.documents[1].rows.map((row,index)=>({observationID:'inline-role:'+index,kind:'literal-role-data',title:row.title,country:null,qualified:false,sourceNativeRecord:clone(row),reason:'workplace-country-browser-activation-and-application-binding-unqualified'}))
  audit.observations.push({observationID:'inline-internship',kind:'internship-intake-signal',country:null,qualified:false,sourceNativeHTML:audit.opening.documents[1].internshipHTML,reason:'generic-internship-intake-is-not-a-qualified-vacancy'})
  audit.observedRecordCount=9;audit.observedVacancyCount=8;audit.qualifiedRecordCount=0;audit.heldRecordCount=9;audit.verifiedAt=observedAt;audit.completedAt=new Date().toISOString();reader.check()
  if(options.onAudit)await reader.wait(()=>options.onAudit(clone(audit)))
  if(options.onRecords)await reader.wait(()=>options.onRecords(clone(audit.observations)))
  reader.check();const jobs=attachSourceObservationEvidence([],audit);Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,{status:'coverage-gap',surface:profile.documents[1].url,firstParty:true,listingComplete:false,lifecycleCleanupAllowed:false,pagesFetched:2,reportedTotal:null,indiaFacetCount:null,verifiedAt:observedAt,
   reason:'Eight literal deferred-programme role records and one generic internship signal retained; workplace country, browser activation, application binding and company inventory remain unqualified.'})
  reader.check();success=true;return jobs
 }catch(error){caller?.throwIfAborted();if(error&&typeof error==='object'&&Object.isExtensible(error))Object.defineProperty(error,'nativeCollectionEvidence',{value:audit,configurable:true});throw error}
 finally{reader.close(success)}
}
