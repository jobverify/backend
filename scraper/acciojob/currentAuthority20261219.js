import {createHash} from 'node:crypto'
import {readNativeDocument,readNativeAttributeTokens} from '../../scraper-support/utils/activeNativeHtml.js'
import {readVisibleNativeDocument} from '../../scraper-support/utils/visibleNativeHtml.js'
import profiles from './currentAuthority20261219.json' with {type:'json'}

const handoff='https://acciojob.keka.com/careers'
const digest=value=>createHash('sha256').update(value).digest('hex')
const clean=value=>String(value??'').replace(/\s+/g,' ').trim()
// This model describes authority-affecting declarations, not unrelated prose.
// Visit the original parsed tree, including hidden ancestors. Plain template
// content remains inert; declarative shadow roots/framework directives do not.
export function collectAccioAuthorityContext(html){
 const doc=readNativeDocument(html,{sourceRanges:true}),root=doc.nodes(n=>n.tag==='root')[0],declarations=[],anchors=[]
 const attributes=node=>node.tag==='root'?[]:readNativeAttributeTokens(html.slice(node.sourceStart+1+node.tag.length,node.sourceOpenEnd-1).replace(/\/$/,''))
 const nodeModel=node=>({tag:node.tag,attributes:attributes(node)})
 const walk=(node,path=[])=>{
  if(typeof node==='string')return
  const current=[...path,nodeModel(node)],attrs=node.attrs
  const templateActive=node.tag==='template'&&Object.keys(attrs).some(key=>key==='shadowrootmode'||/^(?:x-|@|:)/.test(key))
  if(node.tag==='template'&&!templateActive)return
  if(node.tag==='a'&&attrs.href===handoff)anchors.push({path:current,label:clean(doc.text(node))})
  const handlers=Object.keys(attrs).some(key=>/^(?:on|x-|@|:)/.test(key)||key==='srcdoc'||key==='shadowrootmode')
  const script=node.tag==='script',activeScript=script&&(!attrs.type||/^(?:module|(?:text|application)\/(?:java|ecma)script)$/i.test(attrs.type))
  const context=handlers||['style','link','base','iframe','frame','frameset','object','embed'].includes(node.tag)
   ||node.tag==='meta'&&Object.hasOwn(attrs,'http-equiv')||activeScript||templateActive
   ||Object.entries(attrs).some(([key,value])=>['href','src','action','formaction','data'].includes(key)&&/^\s*(?:javascript|vbscript|data):/i.test(value))
  // Foreign-content integration/activation is not inferred by this reader.
  // Preserve its entire genuine authored subtree as a finite declaration.
  const foreign=['svg','math'].includes(node.tag)
  if(context||foreign)declarations.push({path:current,...(activeScript||node.tag==='style'?{bodyBytes:Buffer.byteLength(node.raw??''),bodySha256:digest(node.raw??'')}:{}),...(foreign?{subtreeSha256:digest(html.slice(node.sourceStart,node.sourceEnd??node.sourceOpenEnd))}:{} )})
  if(foreign)return
  for(const child of node.children)walk(child,current)
 }
 walk(root)
 return {anchors,declarations}
}
export const accioCurrentStylesheets=profiles.current.stylesheets
export function qualifyAccioAuthorityContext(html){
 const model=collectAccioAuthorityContext(html),serialized=JSON.stringify(model)
 const stylesheetsRequired=profiles.current.stylesheets.every(sheet=>model.declarations.some(({path})=>{
  const node=path.at(-1),attrs=Object.fromEntries(node.attributes)
  return node.tag==='link'&&attrs.rel==='stylesheet'&&new URL(attrs.href,'https://acciojob.com/').href===sheet.url
 }))
 const cohort=Object.entries(profiles).find(([,profile])=>JSON.stringify(profile.model)===serialized)?.[0]
 if(cohort==='historical'){
  const visible=readVisibleNativeDocument(html,{strict:true}).nodes(node=>node.tag==='a'&&node.attrs.href===handoff)
  return {cohort,stylesheetsRequired:false,currentContextQualified:true,visibilityQualified:visible.length===1,reasons:visible.length===1?[]:['historical-inline-visibility-unqualified']}
 }
 // Full byte/cohort qualification does not imply evaluated CSS visibility.
 // Current sheets contain conditional/unsupported selectors and an external
 // font import. No programme is executed and no positive visibility is invented.
 return {cohort:cohort??'unreviewed',stylesheetsRequired,currentContextQualified:cohort==='current',visibilityQualified:false,reasons:[...(cohort==='current'?[]:['corporate-authority-context-changed']),'current-external-css-visibility-unqualified']}
}
export function summarizeAccioStylesheet(url,body){return {url,bytes:Buffer.byteLength(body),sha256:digest(body)}}
