import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readLiteralModel} from '../../scraper-support/native-sources/literalModel.js'
import {need} from './currentFacts20261120.js'

const property=(node,key)=>node?.type==='MemberExpression'&&!node.computed&&node.property?.name===key
const nextPush=node=>node?.type==='CallExpression'&&property(node.callee,'push')&&property(node.callee.object,'__next_f')&&node.callee.object.object?.name==='self'
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes)
const json=text=>readLiteralModel(text).value
export const descendants=node=>[node,...node.children.filter(n=>typeof n!=='string').flatMap(descendants)]

// Read literal server packets only. Publisher programs and hydration effects
// are never evaluated. Other inline declarations are checked separately.
export function literalFlight(script){
 const ast=parse(script,{ecmaVersion:'latest',sourceType:'script'}),parts=[]
 for(const statement of ast.body){
  const call=statement.type==='ExpressionStatement'?statement.expression:null
  if(!nextPush(call)){
   need(script.slice(statement.start,statement.end).replace(/;$/,'')==='(self.__next_f=self.__next_f||[]).push([0])','unreviewed Flight bootstrap effect')
   continue
  }
  need(call.arguments.length===1,'nonliteral Flight argument')
  const arg=call.arguments[0],value=json(script.slice(arg.start,arg.end))
  need(Array.isArray(value)&&value.length===2&&value[0]===1&&typeof value[1]==='string','invalid Flight text packet')
  parts.push(value[1])
 }
 need(ast.body.length>0,'empty Flight program')
 return parts
}

export function flightDocument(html){
 const doc=readNativeDocument(html),nodes=descendants(doc.nodes(n=>n.tag==='root')[0]),parts=[]
 for(const node of nodes.filter(n=>n.tag==='script'&&(n.raw??'').includes('self.__next_f'))){
  need(Object.keys(node.attrs).length===0&&!node.inert&&!node.inactive,'inactive or altered Flight carrier')
  parts.push(...literalFlight(node.raw))
 }
 need(parts.length>0,'current native Flight packets unavailable')
 const stream=Buffer.from(parts.join('')),models=new Map(),imports=new Map(),texts=new Map(),seen=new Set(),asyncStreams=new Map();let at=0
 need(stream.length<=4000000,'Flight stream exceeds finite bound')
 while(at<stream.length){
  if(stream[at]===10||stream[at]===13){at++;continue}
  const colon=stream.indexOf(58,at)
  need(colon>=at&&colon-at<16,'invalid Flight frame identity')
  const id=decode(stream.subarray(at,colon));need(/^[a-f0-9]*$/.test(id),'invalid Flight frame identity');at=colon+1
  if(stream[at]===84){
   need(!seen.has(id),'duplicate Flight frame');seen.add(id)
   const comma=stream.indexOf(44,at+1),lengthText=decode(stream.subarray(at+1,comma))
   need(id&&comma>at+1&&/^[a-f0-9]{1,8}$/.test(lengthText),'invalid Flight text length')
   const length=parseInt(lengthText,16),end=comma+1+length
   need(length<=4000000&&end<=stream.length,'truncated Flight text')
   texts.set(id,decode(stream.subarray(comma+1,end)));at=end;continue
  }
  let end=stream.indexOf(10,at);if(end<0)end=stream.length
  const row=decode(stream.subarray(at,end));at=end+1
  if(!id)continue
  if(row==='X'){need(!seen.has(id),'duplicate Flight frame');seen.add(id);asyncStreams.set(id,false);continue}
  if(row==='C'){need(asyncStreams.get(id)===false,'invalid Flight stream close');asyncStreams.set(id,true);continue}
  need(!seen.has(id),'duplicate Flight frame');seen.add(id)
  if(row.startsWith('I'))imports.set(id,json(row.slice(1)))
  else if(/^[[{"]/.test(row)||['null','true','false'].includes(row))models.set(id,json(row))
 }
 need([...asyncStreams.values()].every(Boolean)&&models.has('0'),'incomplete Flight root/stream')
 const resolve=(value,chain=new Set(),depth=0)=>{
  need(depth<128,'Flight model depth exceeded')
  if(typeof value==='string'){
   if(value.startsWith('$$'))return value.slice(1)
   const match=/^\$([a-f0-9]+)$/.exec(value)
   if(!match)return value
   const key=match[1];need(!chain.has(key),'cyclic Flight reference')
   if(texts.has(key))return texts.get(key)
   need(models.has(key),'unresolved Flight field')
   return resolve(models.get(key),new Set([...chain,key]),depth+1)
  }
  if(Array.isArray(value))return value.map(v=>resolve(v,chain,depth+1))
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,resolve(v,chain,depth+1)]))
  return value
 }
 // Resolve only the value at an actual React children edge. This deliberately
 // does not discover components inside state, fallback or arbitrary props.
 const renderElement=(value,chain=new Set())=>{
  need(chain.size<128,'rendered Flight child depth exceeded')
  if(typeof value==='string'){
   const match=/^\$(?:L)?([a-f0-9]+)$/.exec(value)
   need(match&&models.has(match[1])&&!chain.has(match[1]),'missing/cyclic rendered Flight child')
   return renderElement(models.get(match[1]),new Set([...chain,match[1]]))
  }
  need(Array.isArray(value)&&value.length===4&&value[0]==='$'&&typeof value[1]==='string'
   &&value[3]&&typeof value[3]==='object'&&!Array.isArray(value[3]),'unreviewed rendered Flight child element')
  return value
 }
 const elements=[],visited=new Set()
 const visit=(value,depth=0)=>{
  need(depth<256,'Flight tree depth exceeded')
  if(typeof value==='string'){
   const outlinedMap=/^\$Q([a-f0-9]+)$/.exec(value)
   if(outlinedMap){
    const key=outlinedMap[1],entries=models.get(key)
    need(Array.isArray(entries)&&entries.every(entry=>Array.isArray(entry)&&entry.length===2&&typeof entry[0]==='string')&&new Set(entries.map(entry=>entry[0])).size===entries.length,'invalid Flight outlined map')
    if(!visited.has(key)){visited.add(key);visit(entries,depth+1)}return
   }
   const match=/^\$(?:@|L)?([a-f0-9]+)$/.exec(value)
   if(match&&models.has(match[1])&&!visited.has(match[1])){visited.add(match[1]);visit(models.get(match[1]),depth+1)}return
  }
  if(Array.isArray(value)){
   if(value[0]==='$'&&/^\$L[a-f0-9]+$/.test(value[1])&&value[3]&&typeof value[3]==='object')elements.push(value)
   for(const child of value)visit(child,depth+1)
  }else if(value&&typeof value==='object')for(const child of Object.values(value))visit(child,depth+1)
 }
 visited.add('0');visit(models.get('0'))
 return{doc,nodes,imports,elements,resolve,renderElement}
}
