import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {check} from './currentModels20261117.js'

// Compare the complete captured data graph without executing a remote script.
// Only transport frame boundaries, record order and bijective reference names
// may differ. Reference kinds, sharing, every record and all other HTML remain.
export function currentFlightData(html){
 const doc=readNativeDocument(html)
 const nodes=doc.nodes(n=>n.tag==='script'&&/^self\.__next_f\.push\(/.test(n.raw??''))
 const frames=[...html.matchAll(/<script>self\.__next_f\.push\(([\s\S]*?)\);?<\/script>/g)]
 check(frames.length>0&&frames.length<=128&&frames.length===nodes.length
  &&nodes.every(n=>Object.keys(n.attrs).length===0),'current complete literal Flight frame carriers')
 const chunks=[]
 for(let i=0;i<frames.length;i++){
  const frame=frames[i]
  if(i)check(html.slice(frames[i-1].index+frames[i-1][0].length,frame.index).trim()==='',
   'current contiguous Flight frame block')
  const value=JSON.parse(frame[1])
  check(Array.isArray(value)&&value.length===2&&value[0]===1&&typeof value[1]==='string',
   'current literal-only Flight frame')
  chunks.push(value[1])
 }
 const bytes=Buffer.from(chunks.join(''),'utf8')
 check(bytes.length>0&&bytes.length<=1000000,'bounded complete Flight stream')
 const decode=value=>new TextDecoder('utf-8',{fatal:true}).decode(value)
 const records=new Map(),hints=[]
 let offset=0
 while(offset<bytes.length){
  if(bytes[offset]===10){offset++;continue}
  const colon=bytes.indexOf(58,offset)
  check(colon>=offset,'complete Flight record header')
  const id=decode(bytes.subarray(offset,colon));offset=colon+1
  check(id===''||/^[0-9a-f]+$/.test(id),'current Flight record identity')
  let record
  if(bytes[offset]===84){
   const comma=bytes.indexOf(44,offset),hex=comma<0?'':decode(bytes.subarray(offset+1,comma))
   check(id&&/^[0-9a-f]+$/.test(hex),'complete Flight text byte length')
   const length=Number.parseInt(hex,16),start=comma+1
   check(Number.isSafeInteger(length)&&length>=0&&length<=bytes.length-start,'complete Flight text bytes')
   record={kind:'text',value:decode(bytes.subarray(start,start+length))};offset=start+length
  }else{
   const newline=bytes.indexOf(10,offset),end=newline<0?bytes.length:newline
   const raw=decode(bytes.subarray(offset,end));offset=end+1
   if(!id){
    check(raw.startsWith('HL[')&&Array.isArray(JSON.parse(raw.slice(2))),'current complete Flight resource hint')
    hints.push(raw);continue
   }
   const imported=raw.startsWith('I')
   const value=JSON.parse(imported?raw.slice(1):raw)
   check(!imported||Array.isArray(value),'current Flight import model')
   record={kind:imported?'import':'model',value}
  }
  check(!records.has(id)&&records.size<128,'unique bounded Flight records')
  records.set(id,record)
 }
 const start=frames[0].index,last=frames.at(-1),end=last.index+last[0].length
 return {records,hints,prefix:html.slice(0,start),suffix:html.slice(end)}
}

export function currentFlightDocument(html){
 const {records,hints,prefix,suffix}=currentFlightData(html)
 // The current publisher sometimes serializes its request cache token in the
 // root route segment. Bind that one transport field to this page's canonical
 // path. Queries elsewhere, criteria, imports and all other data remain exact.
 const root=records.get('0'),route=root?.kind==='model'?root.value?.c:null
 if(Array.isArray(route)&&route.length===3&&route[0]===''&&route[1]==='careers'
  &&typeof route[2]==='string'&&root.value.q===''){
  const cached=/^([a-z0-9]+(?:-[a-z0-9]+)*-[1-9]\d*)\?_rsc=[A-Za-z0-9_-]{1,64}$/.exec(route[2])
  if(cached){
   const document=readNativeDocument(html)
   const canonicals=document.nodes(node=>node.tag==='link'&&node.attrs.rel==='canonical')
   check(canonicals.length===1&&canonicals[0].attrs.href==='https://zeoncharging.com/careers/'+cached[1],
    'native request cache route must match the complete canonical job path')
   root.value={...root.value,c:['','careers',cached[1]]}
  }
 }
 const names=new Map(),queue=[],graph=[]
 const bind=id=>{
  check(records.has(id),'complete Flight reference target')
  if(!names.has(id)){names.set(id,names.size);queue.push(id)}
  return names.get(id)
 }
 // Both roots are present in all current native detail captures. Every other
 // record must be reachable; unexpected orphan records are never discarded.
 const roots=['0','f'].map(id=>bind(id))
 const valueModel=(value,depth=0)=>{
  check(depth<=128,'bounded Flight value depth')
  if(typeof value==='string'){
   const reference=/^\$(L|@)?([0-9a-f]+)$/.exec(value)
   return reference?['reference',reference[1]??'',bind(reference[2])]:['literal',value]
  }
  if(Array.isArray(value))return ['array',value.map(child=>valueModel(child,depth+1))]
  if(value&&typeof value==='object')return ['object',Object.entries(value).map(([key,child])=>[key,valueModel(child,depth+1)])]
  return ['literal',value]
 }
 for(let index=0;index<queue.length;index++){
  const record=records.get(queue[index])
  graph.push([record.kind,record.kind==='text'?record.value:valueModel(record.value)])
 }
 check(names.size===records.size,'complete Flight graph includes every native record')
 return {prefix,suffix,hints,roots,graph}
}
