import {createHash} from 'node:crypto'
import profiles from './reviewedCorporatePrograms20261218.json' with {type:'json'}
import {nativeError} from './nativeTransport20261107.js'

const digest=value=>createHash('sha256').update(value).digest('hex')
// These declarations were inspected in the original November and December
// corporate documents. Inline GTM only loads the same analytics account; the
// JSON schema describes this page/employer/video, not a second job inventory.
// The import map and speculation rules declare WordPress navigation/prefetch.
// Program bytes are never executed. Only the two bounded opaque Cloudflare
// context literals may vary; their whole surrounding program stays exact.
const passiveMarker='reviewed-unexecuted-passive-context'
const passiveTemplateSHA256='d4b5fbf02066da705402a97dcc296a64045793492b397b69ba89de09c8652a67'
function inlineDigest(body){
 if(!body.includes('window.__CF$cv$params='))return digest(body)
 const match=body.match(/window\.__CF\$cv\$params=\{r:'([0-9a-f]{16})',t:'([A-Za-z0-9+/=]{16})'\}/)
 if(!match)throw nativeError('Unreviewed corporate inline handoff context')
 const[,ray,time]=match,seconds=Buffer.from(time,'base64').toString('ascii')
 if(!/^[0-9]{10}$/.test(seconds)||Buffer.from(seconds).toString('base64')!==time
  ||digest(body.replaceAll(ray,'<r>').replaceAll(time,'<t>'))!==passiveTemplateSHA256)
  throw nativeError('Unreviewed corporate inline handoff effects')
 return passiveMarker
}
export function qualifyCorporatePrograms(nodes,current){
 const declared={inline:[],external:[]}
 for(const node of nodes.filter(n=>n.tag==='script')){
  if(node.inert||node.nativeTagUnqualified)throw nativeError('Unreviewed hidden corporate program handoff')
  const attrs=Object.fromEntries(Object.entries(node.attrs).sort(([a],[b])=>a.localeCompare(b)))
  const parent=nodes.find(n=>n.children?.includes(node))?.tag,body=node.raw??''
  if(node.attrs.src)declared.external.push({attrs,parent,body})
  else declared.inline.push({attrs,parent,digest:inlineDigest(body)})
 }
 const expected=profiles.find(p=>p.release===(current?'20261218':'20261113'))
 if(JSON.stringify(declared.inline)!==JSON.stringify(expected.inline)
  ||JSON.stringify(declared.external)!==JSON.stringify(expected.external))
  throw nativeError('Unreviewed corporate program declaration handoff')
}
