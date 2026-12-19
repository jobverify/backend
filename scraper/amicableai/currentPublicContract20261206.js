import {createHash} from 'node:crypto'
import {parse} from 'acorn'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const need=(ok,message)=>{if(!ok)throw Error('amicable native: '+message)}
const hash=value=>createHash('sha256').update(value).digest('hex')

// Only request-duration literals vary in this standalone telemetry assignment.
// Its endpoint, account, transaction name and all other executable tokens stay bound.
export function normalizePublicTelemetry(source){
 if(!/^\s*window\.NREUM\|\|\(NREUM=\{\}\);NREUM\.info=/.test(source))return source
 need(source.length<2000,'public telemetry script exceeded its bound')
 const tree=parse(source,{ecmaVersion:'latest'}),assignment=tree.body[1]?.expression,member=assignment?.left
 need(tree.body.length===2&&assignment?.type==='AssignmentExpression'&&assignment.operator==='='
  &&member?.type==='MemberExpression'&&!member.computed&&member.object.name==='NREUM'&&member.property.name==='info'
  &&assignment.right?.type==='ObjectExpression','public telemetry script changed')
 const edits=[]
 for(const name of ['queueTime','applicationTime']){
  const matches=assignment.right.properties.filter(p=>p.type==='Property'&&!p.computed&&(p.key.name??p.key.value)===name)
  const property=matches[0],value=property?.value
  need(matches.length===1&&property.kind==='init'&&value?.type==='Literal'&&typeof value.value==='number'
   &&Number.isFinite(value.value)&&value.value>=0,'public telemetry duration changed')
  edits.push({start:value.start,end:value.end})
 }
 for(const edit of edits.sort((a,b)=>b.start-a.start))source=source.slice(0,edit.start)+'0'+source.slice(edit.end)
 return source
}

export function nativeScriptPlan(html){
 const doc=readNativeDocument(html),scripts=[]
 const visit=node=>{
  if(typeof node==='string'||node.tag==='template')return
  if(node.tag==='script'){
   if(!Object.hasOwn(node.attrs,'nomodule')&&/^(?:|module|(?:text|application)\/(?:java|ecma)script)$/.test(node.attrs.type||''))
    scripts.push({attrs:node.attrs,...(!node.attrs.src?{inlineSha256:hash(normalizePublicTelemetry(node.raw||''))}:{})})
   return
  }
  node.children.forEach(visit)
 }
 visit(doc.nodes(n=>n.tag==='root')[0]);return scripts
}

const nativeDate=(value,label,now)=>{
 if(value===undefined||value===null||value==='')return null
 need(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value),'invalid native '+label)
 const parsed=new Date(value)
 need(Number.isFinite(+parsed)&&parsed.toISOString().replace('.000Z','Z')===value,'invalid native '+label)
 need(label==='posting date'?+parsed<=+new Date(now):+parsed>+new Date(now),'future posting date or expired native vacancy')
 return parsed.toISOString()
}

export function currentStructuredRole(html,row,description,now){
 const doc=readNativeDocument(html),blocks=doc.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')
 need(blocks.length===1,'expected one current native structured role')
 let value
 try{value=JSON.parse(blocks[0].raw)}catch{throw Error('amicable native: invalid structured role JSON')}
 need(value&&value['@type']==='JobPosting'&&value.title===row.name&&value.description===description
  &&value.identifier?.['@type']==='PropertyValue'&&value.identifier.name==='amicable'&&value.identifier.value===474
  &&value.hiringOrganization?.['@type']==='Organization'&&value.hiringOrganization.name==='amicable','native structured role identity or full criteria conflict')
 need(!Object.keys(value).some(k=>/countr|location|workplace|address/i.test(k)&&!['jobLocation','jobLocationType','applicantLocationRequirements'].includes(k)),'unreviewed native structured geography')
 const countries=[]
 if(value.jobLocation!==undefined){
  const place=value.jobLocation,address=place?.address
  need(place?.['@type']==='Place'&&address?.['@type']==='PostalAddress'&&typeof address.addressCountry==='string'
   &&!Object.keys(place).some(k=>!['@type','address'].includes(k))
   &&!Object.keys(address).some(k=>!['@type','streetAddress','addressCountry','addressRegion','addressLocality','postalCode'].includes(k)),
  'unreviewed native structured workplace')
  countries.push(address.addressCountry)
 }
 if(value.applicantLocationRequirements!==undefined){
  const requirement=value.applicantLocationRequirements
  need(value.jobLocationType==='TELECOMMUTE'&&requirement?.['@type']==='Country'&&typeof requirement.name==='string'
   &&Object.keys(requirement).every(k=>['@type','name'].includes(k)),'unreviewed native remote-country restriction')
  countries.push(requirement.name)
 }
 need(countries.length>0,'missing current structured country')
 const postingDate=nativeDate(value.datePosted,'posting date',now),validThrough=nativeDate(value.validThrough,'expiry date',now)
 // The publisher's signed logo URL rotates per response. It is not a vacancy
 // fact; retain stable authored recruitment fields for closing reconciliation.
 const organization={...value.hiringOrganization};delete organization.logo
 return{countries,postingDate,sourcePostingDate:value.datePosted??null,validThrough,
  structured:{...value,hiringOrganization:organization}}
}
