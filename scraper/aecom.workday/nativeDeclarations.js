import {parse} from 'acorn'
import {createHash} from 'node:crypto'
import {activeScripts,ActiveNativeContentError} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'

export const CAREERS='https://aecom.com/careers/'
export const BOARD='https://aecom.jobs/'
export const SEARCH='https://aecom.jobs/api/v1/solr/search'
export const SEARCH_HEADERS={'Accept':'application/json','Content-Type':'application/json','X-Origin':'aecom.jobs'}
export const ROLE_BASE='https://microsites.dejobs.org/aecom-jobs/data/'
export const CLIENTS=[
 ['DAtdo6R6.js','04c42fba4b6ad144ab03d2f625552bb4cd698d6e5be28d3bd4efadab760a9dc0'],
 ['Bj-k6y2n.js','8be9ac61f1acb1d9f74201727a0e78b007842c87e90d5566dcf1a88234012a71'],
 ['CWeW3t5x.js','bd91f0656be03034106990c43a3b0d0c6180fa28c4da46aac335df8e0470bbf2'],
 ['CbUIZfaG.js','0ba27032dc46c265adbfe7b0eae00654c67b74d9c7e61bb97619652c95b98dbe'],
 ['DASvOQNj.js','ee65c62867eeea1d911125b6369cc548e3bed966ae09c8412e50df65151793bd'],
 ['CAga2yW9.js','4af0fa003e42618aff0661049a425b61451995b1a9f67998f8486e596df6f51b'],
 ['CAWFwBWf.js','3649b1d26999bbd1d91f65238c85fecc10aa52665ba6af47d94969348fc083be'],
 ['BfULQbXb.js','0435837b8c21635b43637506d1d0706ba18c0c7ad534abf75f38bd33f5287d64'],
].map(([file,sha256])=>({url:BOARD+'_nuxt/'+file,sha256}))
const ownedErrors=new WeakSet()
export const nativeFailure=message=>{const error=new Error('AECOM native '+message);ownedErrors.add(error);return error}
export const isNativeFailure=error=>error!==null&&typeof error==='object'&&ownedErrors.has(error)
export const nativeContractFailure=message=>Object.assign(nativeFailure(message),{
 abortRetries:true,failureKind:'parser_or_contract_error',sourceScopeComplete:false,lifecycleCleanupAllowed:false,
})
export const need=(ok,message)=>{if(!ok)throw nativeContractFailure(message)}
const readDocument=html=>{
 try{return readVisibleNativeDocument(html,{strict:true})}
 catch(error){if(!(error instanceof ActiveNativeContentError))throw error;throw nativeContractFailure('HTML parse failed: '+error.message)}
}
const readBootstrap=script=>{
 try{return parse(script,{ecmaVersion:'latest'})}
 catch(error){if(!(error instanceof SyntaxError))throw error;throw nativeContractFailure('bootstrap parse failed: '+error.message)}
}

export function verifyCorporateHandoff(html){
 const doc=readDocument(html)
 need(doc.nodes(n=>n.tag==='a'&&n.attrs.href===BOARD).length>0,'corporate recruitment handoff missing')
 return{careersURL:CAREERS,boardURL:BOARD}
}
const staticValue=node=>{
 if(node.type==='Literal'&&(['string','number','boolean'].includes(typeof node.value)||node.value===null))return node.value
 if(node.type==='ArrayExpression')return node.elements.map(staticValue)
 if(node.type==='ObjectExpression'){
  const seen=new Set()
  return Object.fromEntries(node.properties.map(p=>{
   need(p.type==='Property'&&!p.computed&&!p.method&&!p.shorthand&&p.kind==='init','dynamic bootstrap property')
   const key=p.key.type==='Identifier'?p.key.name:p.key.value
   need(typeof key==='string'&&!seen.has(key),'ambiguous bootstrap field');seen.add(key)
   return[key,staticValue(p.value)]
  }))
 }
 throw nativeContractFailure('dynamic bootstrap value')
}
export function readBoardDeclaration(html){
 const doc=readDocument(html)
 need(doc.nodes(n=>n.tag==='script'&&n.attrs.src===new URL(CLIENTS[0].url).pathname&&n.attrs.type==='module').length===1,'active reviewed entry module missing')
 const configs=[]
 for(const script of activeScripts(html)){
  // Only the small native config script is parsed, never imported or evaluated.
  if(!script.includes('window.__NUXT__.config'))continue
  const ast=readBootstrap(script)
  for(const row of ast.body){
   const e=row.type==='ExpressionStatement'&&row.expression
   if(e?.type==='AssignmentExpression'&&e.operator==='='&&script.slice(e.left.start,e.left.end)==='window.__NUXT__.config')configs.push(staticValue(e.right))
  }
 }
 need(configs.length===1,'missing or ambiguous native configuration')
 const config=configs[0],p=config.public
 need(!Object.hasOwn(p||{},'api-url'),'unreviewed public search API override')
 need(p?.['api-proxy']===true,'unreviewed native API proxy')
 need(p?.source==='solr'&&p['x-origin']==='aecom.jobs'&&p['job-folder']==='aecom-jobs'&&p.num_items===10&&p['add-assets']==='','unreviewed search or role configuration')
 need(Array.isArray(p.buids)&&p.buids.length===2&&p.buids[0]===55872&&p.buids[1]===38582,'native business IDs changed')
 need(p.filters?.filter(f=>f.display==='Country'&&f.key==='country'&&f.name==='location').length===1,'native country filter changed')
 need(config.app?.baseURL==='/'&&config.app?.buildAssetsDir==='/_nuxt/','native asset base changed')
 // Retain only reviewed public selectors, excluding unrelated browser API keys.
 return{boardURL:BOARD,source:p.source,origin:p['x-origin'],jobFolder:p['job-folder'],numItems:10,buids:[...p.buids],countryFilter:{display:'Country',key:'country',name:'location'},addAssets:false,buildID:config.app.buildId,clientContracts:CLIENTS.map(c=>({...c})),programsExecuted:false}
}
export function verifyClient(bytes,contract){
 need(createHash('sha256').update(bytes).digest('hex')===contract.sha256,'published client contract changed: '+new URL(contract.url).pathname)
}
