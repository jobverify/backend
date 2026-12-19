import {parse} from 'acorn'
import {readLiteralFlightRecords} from '../../scraper-support/utils/kulaFlight.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {need,one} from './currentFacts20261120.js'
import {scriptKind} from './currentScriptKind20261120.js'

const functions=new Set(['FunctionExpression','ArrowFunctionExpression','FunctionDeclaration'])
const children=node=>Object.values(node).flatMap(value=>(Array.isArray(value)?value:[value]).filter(value=>value&&typeof value==='object'&&typeof value.type==='string'))
function* walk(node,{owned=false}={}){yield node;for(const child of children(node))if(!owned||!functions.has(child.type))yield*walk(child,{owned})}
const name=node=>node?.computed?null:node?.key?.name??node?.key?.value
const member=(node,object,property)=>node?.type==='MemberExpression'&&!node.computed&&node.object?.name===object&&node.property?.name===property

export function currentOwnFlightModel(d,roleID=null){
 const originalNodes=d.nodes(n=>n.tag==='script'&&(n.raw??'').includes('self.__next_f'))
 need(originalNodes.length>0&&originalNodes.length<=128,'current own Flight frames unavailable')
 for(const node of originalNodes)need(!node.attrs.src&&scriptKind(node)==='classic','original Flight frame is not a classic inline script')
 const originalHTML=originalNodes.map(node=>'<script>'+node.raw+'</script>').join('')
 let records
 try{records=readLiteralFlightRecords(originalHTML,{allowEmptyAsyncStreams:true})}catch(error){need(false,'current original Flight data malformed: '+error.message)}
 need(records&&records.size<=2000,'finite current Flight records unavailable')
 const field=roleID?'posting':'jobPostings',found=[]
 let visited=0
 function visit(value,recordID,depth=0){
  need(depth<=48&&++visited<=50000,'finite current Flight recruitment model exceeded')
  if(!value||typeof value!=='object')return
  if(Array.isArray(value)&&value[0]==='$'&&value[3]&&Object.hasOwn(value[3],field))found.push({value,recordID})
  for(const child of Object.values(value))visit(child,recordID,depth+1)
 }
 for(const [id,record]of records)if(record.kind==='model')visit(record.value,id)
 const selected=one(found,'current Flight recruitment component'),element=selected.value,ref=/^\$L([a-f\d]+)$/i.exec(element[1])
 try{readLiteralModel(records.get(selected.recordID).raw)}catch(error){need(false,'current recruitment Flight literal malformed: '+error.message)}
 need(ref,'current Flight recruitment client reference unavailable')
 const imported=records.get(ref[1])
 need(imported?.raw.startsWith('I['),'current Flight recruitment import unavailable')
 const declaration=readLiteralModel(imported.raw.slice(1)).value
 need(Array.isArray(declaration)&&declaration.length===3&&Number.isSafeInteger(declaration[0])&&Array.isArray(declaration[1])
  &&declaration[2]===(roleID?'JobPostingPage':'Careers'),'current Flight recruitment export differs')
 function text(value,seen=new Set()){
  need(typeof value==='string','current Flight text value malformed')
  const reference=/^\$([a-f\d]+)$/i.exec(value)
  if(!reference){need(!value.startsWith('$'),'unsupported Flight control token in recruitment text');return value}
  need(seen.size<16&&!seen.has(reference[1]),'cyclic Flight recruitment text reference');seen.add(reference[1])
  const record=records.get(reference[1]);need(record&&typeof record.value==='string','missing Flight recruitment text reference')
  return record.kind==='text'?record.value:text(record.value,seen)
 }
 const declaredScripts=new Set(d.nodes(n=>n.tag==='script'&&n.attrs.src).map(n=>n.attrs.src))
 const programmePaths=declaration[1].map(value=>{
  const path=text(value)
  need(/^\/_next\/static\/immutable\/chunks\/[a-zA-Z\d_-]+\.js$/.test(path)&&declaredScripts.has(path),'Flight component programme is not declared by the current page')
  return path
 })
 need(programmePaths.length>0&&programmePaths.length<=64&&new Set(programmePaths).size===programmePaths.length,'current Flight programme scope differs')
 const originalModel=structuredClone(element[3]),props=structuredClone(originalModel)
 if(roleID){
  need(props.posting?.id===roleID,'current Flight own role identity differs')
  props.posting.descriptionHtml=text(props.posting.descriptionHtml)
  props.posting.descriptionPlain=text(props.posting.descriptionPlain)
  need(props.posting.linkedData&&typeof props.posting.linkedData==='object','current Flight linked role data unavailable')
  props.posting.linkedData.description=text(props.posting.linkedData.description)
 }
 return{kind:'flight',originalModel,props,originalNodes,recordID:selected.recordID,
  component:{moduleId:declaration[0],exportName:declaration[2],programmePaths},programmesExecuted:false}
}

function modules(programmes){
 const registry=new Map()
 for(const programme of programmes){
  const tree=parse(programme.text,{ecmaVersion:'latest'})
  const registration=one(tree.body.filter(s=>s.type==='ExpressionStatement'&&s.expression.type==='CallExpression'&&s.expression.callee?.property?.name==='push'),'current programme registration').expression
  need(programme.text.slice(registration.callee.object.start,registration.callee.object.end).includes('globalThis.TURBOPACK')
   &&registration.arguments.length===1&&registration.arguments[0].type==='ArrayExpression','current programme module registry differs')
  let ids=[]
  for(const node of registration.arguments[0].elements.slice(1)){
   if(node?.type==='Literal'&&Number.isSafeInteger(node.value)){ids.push(node.value);continue}
   need(node&&functions.has(node.type)&&ids.length&&[1,3].includes(node.params.length)&&node.params.every(p=>p.type==='Identifier'),'current module factory differs')
   for(const id of ids){need(!registry.has(id),'duplicate current module identity');registry.set(id,{node,url:programme.url,moduleIds:[...ids],id})}ids=[]
  }
  need(ids.length===0,'current module factory missing')
 }
 return registry
}
function exported(entry,exportName){
 const module=entry.node
 need(module.params.length===1,'current recruitment module context differs')
 const call=one([...walk(module.body,{owned:true})].filter(n=>n.type==='CallExpression'&&member(n.callee,module.params[0].name,'s')
  &&(n.arguments.length===1&&entry.moduleIds.length===1||n.arguments.length===2&&n.arguments[1]?.value===entry.id)),'current module exports')
 need(call.arguments[0].type==='ArrayExpression','current export tuple differs')
 const values=call.arguments[0].elements
 need(values.length===3&&values[0]?.value===exportName&&values[1]?.value===0&&functions.has(values[2]?.type),'current recruitment export binding differs')
 return values[2]
}
function lexical(module,identifier){
 const declaration=one([...walk(module.body,{owned:true})].filter(n=>n.type==='VariableDeclarator'&&n.id?.type==='Identifier'&&n.id.name===identifier),'current module lexical binding')
 need(![...walk(module.body)].some(n=>(n.type==='AssignmentExpression'&&n.left?.name===identifier)||(n.type==='UpdateExpression'&&n.argument?.name===identifier)),'current module lexical binding was mutated')
 return declaration.init
}
export function qualifyFlightProgramme(primary,role,programmes,boardURL){
 need(primary.state?.kind==='flight'&&role.state?.kind==='flight','current Flight handoff requires both corporate pages')
 const ownPaths=new Set(primary.state.component.programmePaths)
 const paths=role.state.component.programmePaths.filter(path=>!ownPaths.has(path))
 need(paths.length>0&&paths.length<=8&&programmes.length===paths.length,'current role programme count differs')
 for(const programme of programmes)need(paths.some(path=>new URL(path,role.url).href===programme.url),'undeclared current role programme')
 const registry=modules(programmes),producer=registry.get(role.state.component.moduleId)
 need(producer,'current own role producer module unavailable')
 const view=exported(producer,role.state.component.exportName)
 need(view.params.length===1&&view.params[0].type==='ObjectPattern','current role producer parameter differs')
 const posting=one(view.params[0].properties.filter(p=>name(p)==='posting'),'current own posting parameter').value
 need(posting.type==='Identifier','current own posting parameter alias differs')
 const form=one([...walk(view.body)].filter(n=>n.type==='Property'&&name(n)==='applicationForm'),'current own role application form').value
 need(form.type==='CallExpression'&&form.arguments.length===2&&form.arguments[0].type==='MemberExpression'&&!form.arguments[0].computed&&form.arguments[0].object.type==='Identifier'&&form.arguments[1].type==='ObjectExpression','current native form component differs')
 const attributes=form.arguments[1].properties,property=key=>one(attributes.filter(p=>name(p)===key),'current form '+key).value
 need(member(property('jobPostingId'),posting.name,'id')&&member(property('applyLink'),posting.name,'applyLink'),'current role identity/application are not passed to the native form')
 const imported=lexical(producer.node,form.arguments[0].object.name)
 need(imported?.type==='CallExpression'&&member(imported.callee,producer.node.params[0].name,'i')&&imported.arguments.length===1&&Number.isSafeInteger(imported.arguments[0].value),'current native form import differs')
 const consumer=registry.get(imported.arguments[0].value)
 need(consumer,'current native form module unavailable')
 const native=exported(consumer,form.arguments[0].property.name)
 need(native.params.length===1&&native.params[0].type==='ObjectPattern','current native form parameters differ')
 const jobId=one(native.params[0].properties.filter(p=>name(p)==='jobPostingId'),'current native job identity').value
 need(jobId.type==='Identifier','current native identity alias differs')
 const settings=one([...walk(native.body)].filter(n=>n.type==='ObjectExpression'&&n.properties.some(p=>name(p)==='ashbyBaseJobBoardUrl')),'current native form settings')
 const setting=key=>one(settings.properties.filter(p=>name(p)===key),'current native '+key).value
 need(setting('displayMode').value==='application-form-only'&&setting('jobPostingId').name===jobId.name,'current native form mode/identity differs')
 function literal(node,depth=0){
  need(depth<8,'finite native board declaration exceeded')
  if(node.type==='Literal'&&typeof node.value==='string')return node.value
  if(node.type==='Identifier')return literal(lexical(consumer.node,node.name),depth+1)
  need(node.type==='TemplateLiteral','native board declaration is not a literal template')
  return node.quasis.map((part,i)=>part.value.cooked+(i<node.expressions.length?literal(node.expressions[i],depth+1):'')).join('')
 }
 need(literal(setting('ashbyBaseJobBoardUrl'))===boardURL&&role.applyLink===boardURL+'/'+role.id,'current employer-declared native account differs')
 return{boardURL,roleId:role.id,applyLink:role.applyLink,producerModuleId:role.state.component.moduleId,
  consumerModuleId:imported.arguments[0].value,producerURL:producer.url,consumerURL:consumer.url,programmesExecuted:false}
}
