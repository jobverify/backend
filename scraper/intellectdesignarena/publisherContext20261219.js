import {createHash} from 'node:crypto'
import {parse} from 'acorn'
const policyURLs=new Set([
 'https://intellectdesign.com/media/intellect-global-transaction-banking-and-credit-agricole-cib-forge-a-strategic-partnership-for-cash-pooling-digital-transformation/',
 'https://intellectdesign.com/resources/blog/the-great-europe-banking-transformation-is-composable-architecture-the-big-game-changer/',
])
const property=(node,key)=>{
 if(node?.type!=='ObjectExpression')throw Error('Expected literal metadata object')
 const matches=node.properties.filter(p=>p.type==='Property'&&!p.computed&&p.kind==='init'&&(p.key.value??p.key.name)===key)
 if(matches.length!==1)throw Error('Expected unique literal metadata field')
 return matches[0].value
}
// Only these observed non-recruiting metadata slots vary. The complete remaining
// document, including all scripts, binding consumers and employer links, is hashed.
// This projection is for comparison only: original bodies/models stay untouched.
export function readCareerContext(html){
 try{
  let projected=html
  const forms=[...projected.matchAll(/<div id="(hsform_[1-9]\d{4})" class="hubspot-form-wrap"/g)]
  if(forms.length!==1)return null
  const hubspotId=forms[0][1];projected=projected.slice(0,forms[0].index)+forms[0][0].replace(hubspotId,'hsform_REVIEWED_METADATA')+projected.slice(forms[0].index+forms[0][0].length)
  const scripts=[...projected.matchAll(/<script id="cmplz-cookiebanner-js-extra">([\s\S]*?)<\/script>/g)]
  if(scripts.length!==1)return null
  const script=scripts[0],program=parse(script[1],{ecmaVersion:'latest'})
  if(program.body.length!==1||program.body[0].type!=='VariableDeclaration'||program.body[0].kind!=='var'||program.body[0].declarations.length!==1||program.body[0].declarations[0].id.name!=='complianz')return null
  const root=program.body[0].declarations[0].init,uk=property(property(root,'page_links'),'uk'),links=['cookie-statement','privacy-statement-children'].map(key=>property(property(uk,key),'url'))
  if(links.some(n=>n.type!=='Literal'||typeof n.value!=='string'||!policyURLs.has(n.value))||links[0].value!==links[1].value)return null
  const policyURL=links[0].value,offset=script.index+script[0].indexOf(script[1])
  for(const n of [...links].sort((a,b)=>b.start-a.start))projected=projected.slice(0,offset+n.start)+JSON.stringify('REVIEWED_OWN_POLICY_ARTICLE')+projected.slice(offset+n.end)
  const telemetry=[...projected.matchAll(/\{'wp_alloptions_bytes':'(601048|601086)'\}/g)]
  if(telemetry.length!==1)return null
  const telemetryBytes=telemetry[0][1];projected=projected.slice(0,telemetry[0].index)+"{'wp_alloptions_bytes':'REVIEWED_TELEMETRY_BYTES'}"+projected.slice(telemetry[0].index+telemetry[0][0].length)
  return {sha256:createHash('sha256').update(projected).digest('hex'),hubspotId,policyURL,telemetryBytes}
 }catch{return null}
}
