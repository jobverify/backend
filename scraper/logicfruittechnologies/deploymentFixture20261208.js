// Derived test transport: current root/module plus historical roles and shells.
// This helper never supplies current inventory evidence or contacts a publisher.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'

export const HOME='https://www.logic-fruit.com/'
export const MAIN=HOME+'assets/index-CfBqCJ9S.js'
export const OLD_MAIN=HOME+'assets/index-CAHOli87.js'
export const LIST='https://api.logic-fruit.com/api/jobs?status=published'
export const current=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/deployment-20261208.json.gz',import.meta.url))))
export const historical=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-qualified-20261119.json.gz',import.meta.url))))
export const currentHome=current.responses.find(row=>row.requestedUrl===HOME)
export const currentProgram=current.responses.find(row=>row.requestedUrl===MAIN)
const oldHome=historical.find(row=>row.requestedUrl===HOME)
export function derivedTransport({change=()=>{},historicalClosing=false}={}) {
  const calls=[];let homeReads=0
  return {calls,fetchImpl:async(url,init={})=>{
    assert.equal(init.method,'GET');assert.equal(init.credentials,'omit')
    assert.equal(new Headers(init.headers).get('authorization'),null);assert.equal(new Headers(init.headers).get('cookie'),null)
    calls.push(url);if(url===HOME)homeReads++
    const old=historical.find(row=>row.requestedUrl===url)
    let packet
    if(url===HOME)packet=historicalClosing&&homeReads>1?oldHome:currentHome
    else if(url===MAIN)packet=currentProgram
    else if(old)packet=old.sha256===oldHome.sha256?{...old,bodyBase64:currentHome.bodyBase64}:old
    assert.ok(packet,'No invented URL or publisher acquisition in a derived test: '+url)
    const row={...structuredClone(packet),body:Buffer.from(packet.bodyBase64,'base64').toString('utf8')}
    change(row,url,init,calls.length)
    return Object.defineProperty(new Response(row.body,{status:row.status,headers:row.headers}),'url',{value:row.url})
  }}
}
