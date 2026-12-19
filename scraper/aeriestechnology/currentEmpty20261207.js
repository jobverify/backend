import {createHash} from 'node:crypto'
import {verifyAeriesBinding} from './nativeContract.js'
import {readNativeDocument} from './nativeHtml.js'

const need=(ok,message)=>{if(!ok)throw new Error('Aeries current empty inventory: '+message)}
const sha=text=>createHash('sha256').update(text).digest('hex')
// Reviewed in full against the rendered, unfiltered public board. This program
// declares the global [] filter; its other same-named array is function-local.
const customisationSHA256='8ade963afcb7b97f49b46aa53c5979e67130a1878d516212f5ebf69c41a0cae9'

export const aeriesUnfilteredRequestBody=`{"parameters":'{"intFunctionalArea":0,"intPageIndex":1,"searchKeyword":"","strLocation":"","jobSearch":"","queryString":"","FilterDataSource":[]}'}`

export function inspectAeriesEmptyRound(authority,payload){
 const {corporate,board,controller,main,template}=authority
 const binding=verifyAeriesBinding(corporate,board,controller,main,template)
 need(payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.keys(payload).length===1
  &&Object.hasOwn(payload,'d')&&payload.d==='','Only the exact successful native empty wrapper is reviewed')
 const scripts=readNativeDocument(board).nodes(n=>n.tag==='script'&&!n.attrs.src
  &&/filterDataSource|_customSearchJobsPerPage/.test(n.raw||''))
 need(scripts.length===1,'Unfiltered publisher configuration is missing or ambiguous')
 const script=scripts[0]
 need(!Object.hasOwn(script.attrs,'nomodule')&&[undefined,'','text/javascript','application/javascript'].includes(script.attrs.type),
  'Unfiltered configuration must be an active classic program')
 need(sha(script.raw)===customisationSHA256,'Current complete unfiltered customisation program changed')
 return {payload,contract:{...binding,customisationSHA256,requestBody:aeriesUnfilteredRequestBody,
  emptyMeaning:'reviewed-controller-clears-jobs-and-current-template-renders-no-jobs-found'},
  authoritySHA256:Object.fromEntries(Object.entries(authority).map(([key,value])=>[key,sha(value)]))}
}
