import {parse} from 'acorn'
import {analyze} from 'eslint-scope'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
export const HOME='https://webandcrafts.com/',CAREERS=HOME+'careers',INDEX=CAREERS+'/job-openings',ENDPOINT='https://forms.webandcrafts.com/api/careers/career-job-listing'
const need=(ok,message)=>{if(!ok)throw Object.assign(Error('Webandcrafts current declared protocol: '+message),{nativeContradiction:true,abortRetries:true})},one=(values,label)=>{need(values.length===1,'missing/ambiguous '+label);return values[0]}
const nodes=(node,p)=>!node||typeof node!=='object'?[]:[...(p(node)?[node]:[]),...Object.entries(node).filter(([key])=>!['start','end','loc','range'].includes(key)).flatMap(([,value])=>Array.isArray(value)?value.flatMap(n=>nodes(n,p)):nodes(value,p))],property=(node,key)=>node?.type==='MemberExpression'&&!node.computed&&node.property.name===key,key=p=>p.key?.name??p.key?.value,field=(object,name)=>one(object?.properties?.filter(p=>p.type==='Property'&&!p.computed&&key(p)===name)??[],name).value
export function currentFlight(html){
 const d=readNativeDocument(html),chunks=[]
 for(const script of d.nodes(n=>n.tag==='script'&&!n.attrs.src)){
  const match=/^\s*self\.__next_f\.push\((\[[\s\S]*\])\)\s*;?\s*$/.exec(script.raw??'')
  if(!match)continue
  const value=readLiteralModel(match[1]).value
  if(Array.isArray(value)&&value[0]===1&&typeof value[1]==='string')chunks.push(value[1])
 }
 need(chunks.length>0&&chunks.length<=256,'literal current Flight stream unavailable')
 const bytes=Buffer.from(chunks.join('')),records=new Map(),imports=new Map(),models=new Map(),texts=new Map(),resourceHints=[],openStreams=new Set()
 let at=0
 const hint=(body,id)=>{
  need(body.startsWith('HL'),'unsupported native Flight resource hint')
  const value=readLiteralModel(body.slice(2)).value
  need(Array.isArray(value)&&value.length>=2&&value.length<=3&&typeof value[0]==='string'&&value[0].length>0&&value[0].length<=4096&&['style','font'].includes(value[1]),'unqualified native resource hint')
  if(value.length===3)need(value[2]&&typeof value[2]==='object'&&!Array.isArray(value[2])&&Object.entries(value[2]).every(([key,v])=>['crossOrigin','type','integrity','nonce','fetchPriority','referrerPolicy'].includes(key)&&typeof v==='string'),'unqualified native resource hint options')
  const original={id,tag:'HL',value,originalFrame:(id??'')+':'+body}
  resourceHints.push(original)
  return original
 }
 while(at<bytes.length){
  if(bytes[at]===10){at++;continue}
  if(bytes[at]===58){
   const end=bytes.indexOf(10,at)
   need(end>=at,'unterminated native Flight resource hint')
   hint(new TextDecoder('utf8',{fatal:true}).decode(bytes.subarray(at+1,end)),null)
   at=end+1
   continue
  }
  const prefix=/^([a-f0-9]+):/.exec(bytes.subarray(at,at+32).toString())
  need(prefix,'current Flight framing differs')
  const id=prefix[1]
  at+=prefix[0].length
  const sized=/^T([a-f0-9]+),/.exec(bytes.subarray(at,at+32).toString())
  if(sized){
   need(!records.has(id),'duplicate native Flight record or nonempty native stream')
   const length=parseInt(sized[1],16)
   at+=sized[0].length
   need(length>0&&length<=4000000&&at+length<=bytes.length,'native text record bound differs')
   const value=new TextDecoder('utf8',{fatal:true}).decode(bytes.subarray(at,at+length))
   records.set(id,{kind:'text',value});texts.set(id,value);at+=length
   continue
  }
  const end=bytes.indexOf(10,at)
  need(end>=at,'unterminated native Flight record')
  const body=new TextDecoder('utf8',{fatal:true}).decode(bytes.subarray(at,end))
  at=end+1
  if(body==='C'){
   need(openStreams.has(id),'native stream closes without one empty opening')
   const record=records.get(id)
   record.kind='empty-stream';record.originalFrames.push(id+':C');openStreams.delete(id)
   continue
  }
  need(!records.has(id),'duplicate native Flight record or nonempty native stream')
  if(body==='X'){
   records.set(id,{kind:'open-empty-stream',originalFrames:[id+':X']});openStreams.add(id)
  }else if(body.startsWith('I')){
   const value=readLiteralModel(body.slice(1)).value
   imports.set(id,value);records.set(id,{kind:'import',value})
  }else if(body.startsWith('HL')){
   records.set(id,{kind:'resource-hint',value:hint(body,id)})
  }else if(/^[{["\d-]|^null$|^true$|^false$/.test(body)){
   const value=readLiteralModel(body).value
   models.set(id,value);records.set(id,{kind:'model',value})
  }else need(false,'unsupported meaningful native Flight record')
 }
 need(openStreams.size===0,'native stream remains unclosed')
 need(models.has('0'),'current server Flight root missing')
 const reached=new Set(),owners=[],visit=value=>{
  if(typeof value==='string'){
   const ref=/^\$(?:L|@)?([a-f0-9]+)$/.exec(value)
   if(ref&&models.has(ref[1])&&!reached.has(ref[1])){reached.add(ref[1]);visit(models.get(ref[1]))}
   return
  }
  if(Array.isArray(value)){
   if(value[0]==='$'&&typeof value[1]==='string'&&/^\$L[a-f0-9]+$/.test(value[1])&&value[3]&&typeof value[3]==='object')owners.push({reference:value[1].slice(2),props:value[3],originalTuple:value})
   value.forEach(visit)
  }else if(value&&typeof value==='object')Object.values(value).forEach(visit)
 }
 reached.add('0');visit(models.get('0'))
 return{d,records,imports,models,texts,owners,resourceHints,originalStream:chunks.join('')}
}
export function flightField(html,name){
 const f=currentFlight(html),owner=one(f.owners.filter(owner=>Object.hasOwn(owner.props,name)),'reachable '+name+' current renderer input'),seen=new Set()
 const check=value=>{
  if(typeof value==='string'){
   const ref=/^\$(?:L|@)?([a-f0-9]+)$/.exec(value)
   if(ref){
    need(f.records.get(ref[1])?.kind!=='empty-stream','native role input cannot use an empty route stream')
    if(f.models.has(ref[1])&&!seen.has(ref[1])){seen.add(ref[1]);check(f.models.get(ref[1]))}
   }
  }else if(value&&typeof value==='object')Object.values(value).forEach(check)
 }
 check(owner.props[name])
 return{...f,owner,value:owner.props[name]}
}
export function listingView(html){const f=flightField(html,'jobOpenings'),declaration=one(f.d.nodes(n=>n.tag==='script'&&n.attrs.src&&/^\/_next\/static\/chunks\/app\/careers\/job-openings\/page-[a-zA-Z0-9_-]+\.js$/.test(n.attrs.src)),'active declared listing programme'),programUrl=new URL(declaration.attrs.src,HOME).href,imported=f.imports.get(f.owner.reference);need(Array.isArray(imported)&&Number.isSafeInteger(imported[0])&&Array.isArray(imported[1])&&imported[2]==='default'&&imported[1].includes(declaration.attrs.src.replace('/_next/','')),'current Flight input is not bound to the declared listing export');need([false,null,undefined].includes(f.owner.props.limit)&&[false,null,undefined].includes(f.owner.props.error)&&[false,null,undefined].includes(f.owner.props.isLoading),'current native listing limited/loading/error state');const categories=f.value;need(Array.isArray(categories)&&categories.length>0&&categories.length<=100,'nonempty current native departments unavailable');const seen=new Set();for(const category of categories){need(Number.isSafeInteger(category.id)&&category.id>0&&!seen.has(category.id)&&typeof category.category_name==='string'&&category.category_name.trim()&&Number.isSafeInteger(category.total_openings)&&category.total_openings>=0,'native category identity/count malformed');seen.add(category.id)}return{programUrl,moduleId:imported[0],exportName:imported[2],categories:structuredClone(categories),activeCategories:categories.filter(category=>category.total_openings>0&&category.is_active===true),originalTuple:structuredClone(f.owner.originalTuple),flight:f}}
function returned(fn){if(fn.type==='ArrowFunctionExpression'&&fn.body.type!=='BlockStatement')return fn.body;return one(fn.body.body.filter(n=>n.type==='ReturnStatement'),'own component return').argument}
const literalBoolean=n=>n?.type==='Literal'&&typeof n.value==='boolean'?n.value:n?.type==='UnaryExpression'&&n.operator==='!'&&n.argument.type==='Literal'?!n.argument.value:undefined
const callee=node=>node?.callee?.type==='SequenceExpression'?node.callee.expressions.at(-1):node?.callee,isJSX=node=>node?.type==='CallExpression'&&['jsx','jsxs'].some(name=>property(callee(node),name)),jsxProps=node=>{need(isJSX(node)&&node.arguments[1]?.type==='ObjectExpression','current returned native element unavailable');return node.arguments[1]}
// Traverse actual returned children. Data-shaped dead locals, event handlers,
// analytics and unused properties cannot serve as a rendered publication edge.
function rendered(node){if(!node||typeof node!=='object')return[];if(node.type==='SequenceExpression')return rendered(node.expressions.at(-1));if(node.type==='ConditionalExpression'){const b=literalBoolean(node.test);return b===true?rendered(node.consequent):b===false?rendered(node.alternate):[...rendered(node.consequent),...rendered(node.alternate)]}if(node.type==='LogicalExpression'){const b=literalBoolean(node.left);if(node.operator==='&&'&&b===false||node.operator==='||'&&b===true)return rendered(node.left);return[...rendered(node.left),...rendered(node.right)]}if(isJSX(node)){const children=jsxProps(node).properties.find(p=>p.type==='Property'&&key(p)==='children')?.value;return[node,...rendered(children)]}if(node.type==='ArrayExpression')return node.elements.flatMap(rendered);if(node.type==='CallExpression'&&property(node.callee,'map'))return[node,...rendered(returned(node.arguments[0]))];if(['ArrowFunctionExpression','FunctionExpression'].includes(node.type))return[];return[node,...Object.entries(node).filter(([k])=>!['start','end','loc','range','body'].includes(k)).flatMap(([,v])=>Array.isArray(v)?v.flatMap(rendered):rendered(v))]}
export function readCurrentProtocol(html,text){const view=listingView(html),ast=parse(text,{ecmaVersion:'latest',sourceType:'script',ranges:true}),manager=analyze(ast,{ecmaVersion:2022,sourceType:'script'}),bindings=new Map();for(const scope of manager.scopes)for(const variable of scope.variables)for(const n of[...variable.identifiers,...variable.references.map(reference=>reference.identifier)])bindings.set(n,variable);const variable=node=>node?.type==='Identifier'?bindings.get(node):null,same=(a,b)=>!!variable(a)&&variable(a)===variable(b),resolve=node=>{const v=variable(node),definition=one(v?.defs.filter(def=>def.node.type==='VariableDeclarator')??[],'connected own local declaration').node;need(['ArrowFunctionExpression','FunctionExpression'].includes(definition.init?.type),'connected component/callback not an own function');return definition.init},destructured=(fn,name)=>{const declaration=one(nodes(fn.body,n=>n.type==='VariableDeclarator'&&n.id.type==='ObjectPattern'&&n.id.properties.some(p=>key(p)===name)&&same(n.init,fn.params[0])),'current '+name+' component input');return field(declaration.id,name)},memberPath=(n,root,parts)=>!parts.length?same(n,root):property(n,parts.at(-1))&&memberPath(n.object,root,parts.slice(0,-1))
 const module=one(nodes(ast,n=>n.type==='Property'&&(n.key.value??n.key.name)===view.moduleId&&n.value?.type==='FunctionExpression'),'current Flight-declared module').value;need(module.params.length===3,'native module export shape differs');const exportCall=one(module.body.body.filter(n=>n.type==='ExpressionStatement'&&n.expression.type==='CallExpression'&&property(n.expression.callee,'d')&&same(n.expression.callee.object,module.params[2])&&same(n.expression.arguments[0],module.params[1])),'reachable native module exports').expression,exported=field(exportCall.arguments[1],view.exportName),component=resolve(returned(exported)),categories=destructured(component,'jobOpenings'),categoryMap=one(rendered(returned(component)).filter(n=>n.type==='CallExpression'&&property(n.callee,'map')),'actual returned department map'),categoryCallback=categoryMap.arguments[0],categoryElement=returned(categoryCallback),categoryComponent=resolve(categoryElement.arguments[0]);need(isJSX(categoryElement)&&same(field(jsxProps(categoryElement),'item'),categoryCallback.params[0]),'returned category component disconnected from native row')
 need(categoryMap.callee.object.type==='CallExpression'&&property(categoryMap.callee.object.callee,'slice'),'native department selection changed');const sliced=categoryMap.callee.object;need(sliced.arguments[0]?.value===0&&sliced.arguments[1]?.type==='ConditionalExpression'&&sliced.arguments[1].consequent.value===3,'native department preview limit semantics changed');const limit=destructured(component,'limit');need(limit.type==='AssignmentPattern'&&literalBoolean(limit.right)===false&&same(sliced.arguments[1].test,limit.left)&&sliced.arguments[1].alternate?.type==='UnaryExpression'&&sliced.arguments[1].alternate.operator==='void','actual current category limit/default/full branch disconnected');const filterVariable=sliced.callee.object,filter=one(nodes(component,n=>n.type==='AssignmentExpression'&&same(n.left,filterVariable)&&n.right?.type==='CallExpression'&&property(n.right.callee,'filter')&&same(n.right.callee.object,categories)),'native department selection input').right,filterCallback=filter.arguments[0];need(filterCallback.type==='ArrowFunctionExpression'&&filterCallback.body.type==='BinaryExpression'&&filterCallback.body.operator==='>'&&filterCallback.body.right.value===0&&memberPath(filterCallback.body.left,filterCallback.params[0],['total_openings']),'native active category filter changed')
 const category=destructured(categoryComponent,'item'),roleMap=one(rendered(returned(categoryComponent)).filter(n=>n.type==='CallExpression'&&property(n.callee,'map')),'actual returned native role map'),state=roleMap.callee.object,stateDeclaration=one(nodes(categoryComponent,n=>n.type==='VariableDeclarator'&&n.id.type==='ArrayPattern'&&same(n.id.elements[0],state)&&n.init?.type==='CallExpression'&&property(callee(n.init),'useState')),'actual native collection state');need(stateDeclaration.init.arguments[0]?.type==='Literal'&&stateDeclaration.init.arguments[0].value===null,'native initial collection state differs');const setter=stateDeclaration.id.elements[1],roleCallback=roleMap.arguments[0],roleElement=returned(roleCallback);need(isJSX(roleElement),'native role map output disconnected');const job=field(jsxProps(roleElement),'job');need(job.type==='ObjectExpression'&&job.properties.length===2&&job.properties[0].type==='SpreadElement'&&same(job.properties[0].argument,roleCallback.params[0]),'returned role does not preserve original native row');const department=field(job,'wac_pro_job_dept');need(department.type==='LogicalExpression'&&department.operator==='||'&&memberPath(department.left,roleCallback.params[0],['wac_pro_job_dept'])&&department.right.type==='ObjectExpression'&&memberPath(field(department.right,'id'),category,['id']),'native department-to-record binding differs')
 const requests=nodes(categoryComponent,n=>n.type==='VariableDeclarator'&&n.init?.type==='AwaitExpression'&&n.init.argument?.type==='CallExpression'&&n.init.argument.callee.type==='Identifier'&&n.init.argument.callee.name==='fetch'&&!variable(n.init.argument.callee));const request=one(requests,'current declared native retrieval'),fetchCall=request.init.argument,url=fetchCall.arguments[0],staticString=n=>n.type==='Literal'&&typeof n.value==='string'?n.value:n.type==='CallExpression'&&property(n.callee,'concat')?[staticString(n.callee.object),...n.arguments.map(staticString)].join(''):null;need(staticString(url)===ENDPOINT,'native retrieval endpoint changed');const options=fetchCall.arguments[1];need(options?.type==='ObjectExpression'&&options.properties.length===3&&field(options,'method').value==='POST'&&field(field(options,'headers'),'Content-Type').value==='application/json','native read-only request declaration changed');const body=field(options,'body');need(body.type==='CallExpression'&&property(body.callee,'stringify')&&body.callee.object.name==='JSON'&&!variable(body.callee.object)&&body.arguments.length===1&&body.arguments[0].type==='ObjectExpression'&&body.arguments[0].properties.length===1&&memberPath(field(body.arguments[0],'wac_pro_job_dept'),category,['id']),'native department read-only request body changed')
 const response=one(nodes(categoryComponent,n=>n.type==='VariableDeclarator'&&n.init?.type==='AwaitExpression'&&n.init.argument.type==='CallExpression'&&property(n.init.argument.callee,'json')&&same(n.init.argument.callee.object,request.id)),'native response JSON'),set=one(nodes(categoryComponent,n=>n.type==='CallExpression'&&same(n.callee,setter)&&n.arguments[0]?.type!=='ArrayExpression'),'native response collection setter'),selection=set.arguments[0];need(selection.type==='LogicalExpression'&&selection.operator==='||'&&selection.right.type==='ArrayExpression'&&selection.right.elements.length===0,'native response error/array projection changed');const conjunctions=n=>n.type==='LogicalExpression'&&n.operator==='&&'?[...conjunctions(n.left),...conjunctions(n.right)]:[n],parts=conjunctions(selection.left);need(parts.length===3&&same(parts[0],response.id)&&memberPath(parts[1],response.id,['status']),'native successful response selection changed');const isVoid=n=>n?.type==='UnaryExpression'&&n.operator==='void'&&n.argument.type==='Literal'&&n.argument.value===0,unwrap=n=>{if(n?.type!=='ConditionalExpression')return n;const target=unwrap(n.alternate),test=n.test,a=test.left,b=test.right;need(isVoid(n.consequent)&&test.type==='LogicalExpression'&&test.operator==='||'&&a.type==='BinaryExpression'&&a.operator==='==='&&a.left.value===null&&a.right.type==='AssignmentExpression'&&a.right.operator==='='&&property(target,'data')&&same(a.right.left,target.object)&&memberPath(a.right.right,response.id,['results'])&&b.type==='BinaryExpression'&&b.operator==='==='&&isVoid(b.left)&&same(b.right,target.object),'actual native nullable response selection changed');return target},selected=unwrap(parts[2]);need(property(selected,'data'),'native role response data property changed');const results=one(nodes(selection,n=>n.type==='AssignmentExpression'&&same(n.left,selected.object)&&memberPath(n.right,response.id,['results'])),'native response results binding');need(results.right,'native results not selected')
 const loader=one(nodes(categoryComponent,n=>['ArrowFunctionExpression','FunctionExpression'].includes(n.type)&&n.async&&nodes(n.body,m=>m===request).length),'current native load callback'),loaderDeclaration=one(nodes(categoryComponent,n=>n.type==='VariableDeclarator'&&n.init===loader),'native loader binding'),events=rendered(returned(categoryComponent)).filter(isJSX).flatMap(n=>jsxProps(n).properties.filter(p=>key(p)==='onClick').map(p=>p.value));need(events.some(event=>{const fn=resolve(event);return nodes(fn,n=>n.type==='LogicalExpression'&&n.operator==='&&'&&n.left.type==='BinaryExpression'&&n.left.operator==='==='&&n.left.left.value===null&&same(n.left.right,state)&&n.right.type==='AwaitExpression'&&n.right.argument.type==='CallExpression'&&same(n.right.argument.callee,loaderDeclaration.id)).length>0}),'native read-only loader not connected to actual current category control')
 const success=one(nodes(loader.body,n=>n.type==='TryStatement'&&nodes(n.block,m=>m===request).length),'current successful retrieval block');need(success.block.body.some(n=>n.type==='VariableDeclaration'&&n.declarations.includes(request))&&success.block.body.some(n=>n.type==='VariableDeclaration'&&n.declarations.includes(response))&&success.block.body.some(n=>n.type==='ExpressionStatement'&&n.expression===set)&&nodes(success.block,n=>n.type==='CallExpression'&&same(n.callee,setter)).length===1,'actual successful native collection setter dead or overwritten');const card=resolve(roleElement.arguments[0]),record=destructured(card,'job'),renderedCard=rendered(returned(card)),links=renderedCard.filter(isJSX).filter(n=>jsxProps(n).properties.some(p=>key(p)==='href')),aliases=new Map();for(const a of nodes(card,n=>n.type==='AssignmentExpression'&&n.left.type==='Identifier'))aliases.set(variable(a.left),a.right);const path=n=>{if(same(n,record))return'$job';if(n?.type==='Identifier'&&aliases.has(variable(n)))return path(aliases.get(variable(n)));if(n?.type==='MemberExpression'&&!n.computed){const parent=path(n.object);return parent?parent+'.'+n.property.name:null}if(n?.type==='ConditionalExpression')return path(n.alternate);return null},href=n=>n?.type==='Literal'&&typeof n.value==='string'?[n.value]:n?.type==='CallExpression'&&property(n.callee,'concat')?[...href(n.callee.object),...n.arguments.flatMap(href)]:path(n)?[path(n)]:[];need(links.length===2,'native title/application public controls differ');const nativeLink=n=>{const type=n.arguments[0];if(type?.type==='Literal')return type.value==='a';if(type?.type!=='MemberExpression'||type.computed||type.object.type!=='Identifier')return false;const definition=variable(type.object)?.defs?.find(def=>def.node.type==='VariableDeclarator')?.node;return definition?.init?.type==='CallExpression'&&same(definition.init.callee,module.params[2])&&definition.init.arguments.length===1&&Number.isSafeInteger(definition.init.arguments[0].value)};need(links.every(nativeLink),'actual returned title/application href is not a native anchor or declared imported link component');const routes=links.map(n=>href(field(jsxProps(n),'href')));need(JSON.stringify(routes[0])===JSON.stringify(['/careers/job-openings/','$job.slug','?job_id=','$job.id','&dept=','$job.wac_pro_job_dept.id'])&&JSON.stringify(routes[1])===JSON.stringify(['/careers/job-openings/','$job.slug']),'native current public identity/application routes changed');need(renderedCard.some(n=>memberPath(n,record,['title']))&&rendered(jsxProps(links[1]).properties.find(p=>key(p)==='children')?.value).some(n=>n.type==='Literal'&&n.value==='Apply now'),'native returned title/current application label disconnected')
 return{endpoint:ENDPOINT,method:'POST',bodyField:'wac_pro_job_dept',moduleId:view.moduleId,programUrl:view.programUrl,activeCategoryIds:view.activeCategories.map(category=>category.id),categories:view.categories,programExecuted:false,wholeProgramPinned:false,nativePublishedHref:(slug,id,department)=>INDEX+'/'+slug.replace(/^\//,'')+'?job_id='+id+'&dept='+department,nativeCanonicalAlternativeHref:slug=>INDEX+'/'+slug.replace(/^\//,''),originalProtocol:{flightTuple:view.originalTuple,connectedExport:view.exportName,selection:'jobOpenings.filter(total_openings>0).slice(0,limit?3:undefined).map(category→actual current control);native response.status/results.data→own state→returned whole-row spread→own role title/public route and Apply alternative'}}
}
