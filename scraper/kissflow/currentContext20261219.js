import {parse} from 'acorn'
import {isDeepStrictEqual} from 'node:util'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {need,sha} from './currentRead20261219.js'
import profile from './currentProfile20261219.json' with {type:'json'}
import currentContexts from './currentContexts20261228.json' with {type:'json'}
const all=node=>[node,...node.children.filter(child=>typeof child!=='string').flatMap(all)]
const one=(nodes,label)=>{need(nodes.length===1,'missing or ambiguous '+label);return nodes[0]}
const keys=['render_id','ticks','page_id','content_group_id','portal_id','app_hs_base_url','cp_hs_base_url','language','analytics_page_type','scp_content_type','analytics_page_id','category_id','folder_id','is_hubspot_user']
function declaration(source,detail){
 let ast
 try{ast=parse(source,{ecmaVersion:'latest',sourceType:'script'})}catch{need(false,'publisher telemetry declaration no longer parses')}
 const statement=one(ast.body,'publisher telemetry statement')
 need(statement.type==='VariableDeclaration'&&statement.kind==='var','publisher telemetry declaration changed')
 const item=one(statement.declarations,'publisher telemetry binding')
 need(item.id.type==='Identifier'&&item.id.name==='hsVars'&&item.init?.type==='ObjectExpression','publisher telemetry binding changed')
 const properties=item.init.properties,expectedKeys=detail?[...keys.slice(0,3),'dynamic_page_id',...keys.slice(3)]:keys
 need(properties.length===expectedKeys.length&&properties.every((property,index)=>property.type==='Property'&&property.kind==='init'&&!property.computed&&!property.method&&!property.shorthand&&property.key.type==='Identifier'&&property.key.name===expectedKeys[index]&&property.value.type==='Literal'),'publisher telemetry whole data schema changed')
 const render=properties[0].value,ticks=properties[1].value
 need(typeof render.value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(render.value)&&/^"[0-9a-f-]{36}"$/.test(render.raw),'publisher render identifier format changed')
 need(Number.isSafeInteger(ticks.value)&&/^\d{13}$/.test(ticks.raw),'publisher telemetry ticks format changed')
 return{properties,render,ticks}
}

// These two public analytics literals are retained as data, never executed or
// used for requests, vacancy identity, country or browser-equivalence claims.
// Every other byte of the complete document remains bound to its saved profile.
export function currentDocumentContext(html,index){
 const expected=profile.documents[index]
 const current = currentContexts.find(context => context.url === expected.url)
 const programme=one(expected.model.programmes.filter(item=>item.source.startsWith('\nvar hsVars = {')),'saved publisher telemetry programme')
 const doc=readNativeDocument(html,{sourceRanges:true}),nodes=all(one(doc.nodes(node=>node.tag==='root'),'document'))
 const node = one(nodes.filter(item => item.tag === 'script' && item.raw?.startsWith('\nvar hsVars = {')
  && (item.sourceStart === programme.start || item.sourceStart === current?.programmeStart)), 'owned publisher telemetry script')
 const historicalCarrier = node.sourceStart === programme.start && node.sourceEnd === programme.end
 const currentCarrier = current && node.sourceStart === current.programmeStart && node.sourceEnd === current.programmeEnd
 need((historicalCarrier || currentCarrier) && isDeepStrictEqual(node.attrs,programme.attrs),'publisher telemetry enclosing context changed')
 const raw=node.raw??'',actual=declaration(raw,index>0),original=declaration(programme.source,index>0)
 for(let position=2;position<actual.properties.length;position++)need(isDeepStrictEqual(actual.properties[position].value.value,original.properties[position].value.value),'publisher telemetry stable field changed: '+actual.properties[position].key.name)
 let canonical=raw
 for(const[name,current,prior]of[['ticks',actual.ticks,original.ticks],['render_id',actual.render,original.render]]){
  need(current.end-current.start===prior.end-prior.start,'publisher telemetry '+name+' literal length changed')
  canonical=canonical.slice(0,current.start)+prior.raw+canonical.slice(current.end)
 }
 need(canonical===programme.source,'whole publisher telemetry programme changed outside two retained data literals')
 need(html.slice(node.sourceOpenEnd,node.sourceCloseStart)===raw,'publisher telemetry original source binding changed')
 const canonicalHTML=html.slice(0,node.sourceOpenEnd)+canonical+html.slice(node.sourceCloseStart)
 const contextSHA256=sha(canonicalHTML)
 const reviewedCurrent = currentCarrier && contextSHA256 === current.sha256
 need(historicalCarrier && contextSHA256 === expected.sha256 || reviewedCurrent,'whole current native document changed: '+expected.url)
 return{contextSHA256,programmeStart:node.sourceStart,canonicalProgramme:canonical,
  ...(reviewedCurrent ? { reviewedModelSHA256: current.modelSHA256 } : {}),
  publisherTelemetry:{render_id:actual.render.value,ticks:actual.ticks.value,originalProgramme:raw,retainedAsUnusedData:true},fullBrowserDocumentEquivalent:false}
}
