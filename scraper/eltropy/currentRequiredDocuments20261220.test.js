import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
globalThis.fetch=async()=>{throw Error('No network in required-document regressions')}
const {run}=await import('./script.js'),original=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-complete-20261220.json.gz',import.meta.url))))
function mutate(html,addition){const match=html.match(/window\.__remixContext\s*=\s*(\{[^]*\});\s*<\/script>/),model=JSON.parse(match[1]),post=model.state.loaderData['routes/$url_token_.jobs_.$job_post_id'].jobPost,content=post.content;assert.equal(html.split(content).length,2);post.content+=addition;return html.replace(content,post.content).replace(match[0],'window.__remixContext = '+JSON.stringify(model)+';</script>')}
for(const row of[
 {name:'relative mandatory qualification document is unread criteria',addition:'<p>Compulsory qualifications are specified in <a href="../mandatory-qualifications.docx">this attached document</a>.</p>',expected:0},
 {name:'ordinary company brochure PDF does not become mandatory criteria',addition:'<p>More about Eltropy: <a href="https://foreign.invalid/company-brochure.pdf">our informational company brochure</a>.</p>',expected:1},
])test(row.name,async()=>{
 let calls=0;const jobs=await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{const p=original.packets[calls++];assert(p);assert.equal(url,p.url);assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit');let html=Buffer.from(p.bodyBase64,'base64').toString('utf8');if(url.endsWith('/4451602009'))html=mutate(html,row.addition);return Object.defineProperty(new Response(html,{status:p.status,headers:p.headers}),'url',{value:p.finalURL})}})
 assert.equal(calls,10);assert.equal(jobs.length,row.expected);assert.equal(jobs.nativeCollectionEvidence.observedVacancyCount,4);assert.equal(jobs.nativeCollectionEvidence.opening.details.length,4);assert.equal(jobs.nativeCollectionEvidence.closing.details.length,4);assert.equal(jobs.nativeCollectionEvidence.companyIndiaTotal,null);assert.equal(jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,false)
})
