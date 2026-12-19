import {parse} from 'acorn'

// Normalize only literal request-duration fields in the publisher's standalone
// New Relic info assignment. Preserve every other token and all executable code.
export function normalizeSearchTelemetry(source){
 if(!/^\s*window\.NREUM\|\|\(NREUM=\{\}\);NREUM\.info=/.test(source))return source
 let tree
 try{tree=parse(source,{ecmaVersion:'latest'})}catch{throw Error('Allstate telemetry declaration changed')}
 const assignment=tree.body[1]?.expression,member=assignment?.left
 if(tree.body.length!==2||assignment?.type!=='AssignmentExpression'||assignment.operator!=='='
  ||member?.type!=='MemberExpression'||member.computed||member.object.name!=='NREUM'||member.property.name!=='info'
  ||assignment.right?.type!=='ObjectExpression')throw Error('Allstate telemetry declaration changed')
 const fields=assignment.right.properties,edits=[]
 for(const name of ['queueTime','applicationTime']){
  const matches=fields.filter(p=>p.type==='Property'&&!p.computed&&(p.key.name??p.key.value)===name)
  const field=matches[0],value=field?.value
  if(matches.length!==1||field.kind!=='init'||value?.type!=='Literal'||typeof value.value!=='number'
   ||!Number.isFinite(value.value)||value.value<0)throw Error('Allstate telemetry duration changed')
  edits.push({start:value.start,end:value.end})
 }
 for(const edit of edits.sort((a,b)=>b.start-a.start))source=source.slice(0,edit.start)+'0'+source.slice(edit.end)
 return source
}
