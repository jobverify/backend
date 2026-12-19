import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {parse} from 'acorn'
const load=p=>JSON.parse(gunzipSync(readFileSync(new URL(p,import.meta.url)))),current=load('./test-data-20261218/current-prefix.json.gz'),before=load('./test-data-20261208/current-handoff.json.gz'),clients=load('./test-data-20261208/current-clients.json.gz'),hash=s=>createHash('sha256').update(s).digest('hex')
const normalized=n=>JSON.parse(JSON.stringify(n,(key,value)=>['start','end','raw'].includes(key)?undefined:value))
function collect(code,predicate,key,selection){const result=new Map(),walk=n=>{if(!n||typeof n!=='object')return;if(predicate(n))result.set(key(n),selection(n,code));for(const value of Object.values(n))for(const child of Array.isArray(value)?value:[value])if(child&&typeof child.type==='string')walk(child)};walk(parse(code,{ecmaVersion:'latest'}));return result}
const modules=code=>collect(code,n=>n.type==='Property'&&typeof n.key?.value==='number'&&['FunctionExpression','ArrowFunctionExpression'].includes(n.value?.type),n=>n.key.value,(n,s)=>s.slice(n.value.start,n.value.end))
const functions=code=>collect(code,n=>n.type==='AssignmentExpression'&&['FunctionExpression','ArrowFunctionExpression'].includes(n.right.type),n=>code.slice(n.left.start,n.left.end),(n,s)=>s.slice(n.right.start,n.right.end))
test('whole current AppRouter program preserves all six complete native handoff modules',()=>{
 const code=current.prefix.find(p=>p.requestedUrl.includes('/page-')).body,a=modules(before.prefix.find(p=>p.requestedUrl.includes('/page-')).body),b=modules(code)
 assert.deepEqual([...b.keys()],[4853,28708,29001,31007,32483,41402,68321]);for(const id of[4853,28708,29001,31007,41402,68321])assert.equal(b.get(id),a.get(id));assert.equal(hash(b.get(28708)),'afb698be705c111987565525136b6369934898a87a34420e5c507b56dfb9aeeb');assert.ok(b.get(32483).includes('Promise.resolve().then(r.bind(r,28708))'));assert.ok(code.endsWith('()=>e(e.s=32483)),_N_E=e.O()}]);'))
})
test('native listing/detail/tenant methods remain complete; only reviewed detail Quill converter wrapper changes',()=>{
 const old=functions(clients.prefix.find(p=>p.requestedUrl.endsWith('/careers.js')).body),fresh=functions(current.prefix.find(p=>p.requestedUrl.endsWith('/careers.js')).body)
 for(const name of clients.protectedFunctionNames){let actual=fresh.get(name);assert.ok(actual&&old.get(name));if(name==='requisitionPageClass.prototype.onGettingRequisition'){assert.equal((actual.match(/encoderFactory.convertQuillLists\(/g)||[]).length,2);actual=actual.replaceAll('encoderFactory.convertQuillLists(encoderFactory.decodeString(this.reqData.jdDisplay))','encoderFactory.decodeString(this.reqData.jdDisplay)')}assert.deepEqual(normalized(parse('('+actual+')',{ecmaVersion:'latest'})),normalized(parse('('+old.get(name)+')',{ecmaVersion:'latest'})),name)}
 const encoder=current.prefix.find(p=>p.requestedUrl.endsWith('/encoder.js'));assert.equal(hash(encoder.body),'bc535028f29f66d34b744894cb709099be52519bb83b5188fac1a1f4936f943e')
})
