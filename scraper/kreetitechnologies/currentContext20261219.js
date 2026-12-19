import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {sha,need} from './currentRead20261219.js'

// A finite publication-context projection, not a whole document or browser
// equivalence claim. Protected carriers and all form contents remain raw only.
// In particular no token value is canonicalized, decoded, or compared here.
export function publicationContext(html){
 need(!/<\s*(?:math|svg|template|iframe|object|embed|base)\b/i.test(html),'unreviewed foreign/inert execution context')
 const doc=readNativeDocument(html,{sourceRanges:true}),root=doc.nodes(n=>n.tag==='root')[0]
 need(!doc.nodes(n=>n.tag==='meta'&&n.attrs['http-equiv']?.toLowerCase()==='refresh').length,'unreviewed native refresh')
 const project=node=>{
  if(typeof node==='string')return node.replace(/\s+/g,' ').trim()
  if(['meta','input','textarea'].includes(node.tag))return {tag:node.tag,unqualifiedCarrier:true}
  if(node.tag==='form')return {tag:node.tag,attrs:node.attrs,unqualifiedContents:true}
  return {tag:node.tag,attrs:node.attrs,inert:!!node.inert,namespace:node.sourceNamespace??null,
   ...(node.raw!==undefined?{rawSHA256:sha(node.raw)}:{}),children:node.children.map(project).filter(value=>value!=='')}
 }
 const programs=[]
 const collect=(node,path=[])=>{if(typeof node==='string')return;if(['script','style','link'].includes(node.tag))programs.push({tag:node.tag,attrs:node.attrs,inert:!!node.inert,path,namespace:node.sourceNamespace,rawSHA256:sha(node.raw??'')});for(const child of node.children)collect(child,[...path,node.tag])}
 collect(root)
 return {publicContextSHA256:sha(JSON.stringify(project(root))),programs,titles:doc.nodes(n=>n.tag==='title').map(n=>n.raw),
  emptyPublicationHeadings:doc.nodes(n=>/^h[1-6]$/.test(n.tag)&&doc.text(n)==='No Open Positions').map(n=>({tag:n.tag,text:doc.text(n)})),
  intakeForms:doc.nodes(n=>n.tag==='form').map(n=>({method:n.attrs.method??'get',action:n.attrs.action??null})),
  publicationOnly:true,protectedCarrierContextQualified:false,formContentsQualified:false}
}
