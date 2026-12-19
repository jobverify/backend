import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {run} from './script.js'

const load=name=>JSON.parse(gunzipSync(readFileSync(new URL('./test-data/'+name,import.meta.url))))
const current=load('current-publisher-20261218.json.gz'),prior=load('current-publisher-20261206.json.gz')
const official='https://kumaran.com/careers/',board='https://careers.kumaran.com/jobs/Careers'
const component='https://kumaran.com/_astro/Careers.pBQTnVGU.js'
const embed='https://static.zohocdn.com/recruit/embed_careers_site/javascript/v1.1/embed_jobs.js'
async function prefix(change=()=>{}){
 const calls=[],stop=Error('Uncaptured portal boundary; no inventory synthesized')
 let error
 try{await run({requestIntervalMs:0,fetchImpl:async(url,init)=>{
  calls.push(url);assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.credentials,'omit')
  if(url===board)throw stop
  const packet=structuredClone(current.packets.find(row=>row.url===url));assert.ok(packet,'Only original current publisher URL: '+url)
  change(packet)
  return Object.defineProperty(new Response(packet.body,{status:packet.status,headers:packet.headers}),'url',{value:packet.responseURL})
 }})}catch(e){error=e}
 return{calls,error,stop}
}

test('December18 current publisher and full Careers program retain the native contract across declared build filenames',()=>{
 for(const packet of current.packets){assert.equal(createHash('sha256').update(packet.body).digest('hex'),packet.bodySHA256);assert.equal(Buffer.byteLength(packet.body),packet.bodyBytes)}
 const replacements=[['about-us.DUdkZ4SE.css','about-us.B3DKfRMr.css'],['Navigation.DRSpgVlw.js','Navigation.CAc1KXGF.js'],['client.D0h5TcuQ.js','client.PmZiNNMH.js'],['Careers.j26F8CzW.js','Careers.pBQTnVGU.js'],['NewsletterSignup.BqTIuyj-.js','NewsletterSignup.BqRN_aVX.js'],['CookieBanner.4mvq0t2C.js','CookieBanner.COeZuU2b.js']]
 assert.equal(replacements.reduce((html,[old,next])=>html.replaceAll(old,next),prior.packets[0].body),current.packets[0].body)
 const old=prior.packets.find(p=>p.url.includes('/Careers.')).body
 assert.equal(old.replaceAll('motion.yem2V_Jh.js','motion.CoPzrCmx.js').replaceAll('HeroBreadcrumb.C46MnNjl.js','HeroBreadcrumb.Zan_VDTu.js').replaceAll('icons.CjHgNQnz.js','icons.B0-rbkzW.js'),current.packets.find(p=>p.url===component).body)
 assert.equal(current.packets.find(p=>p.url===embed).body,prior.packets.find(p=>p.url===embed).body)
})

test('December18 exact publisher reaches its declared native portal',async()=>{
 const result=await prefix();assert.equal(result.error,result.stop)
 assert.deepEqual(result.calls,[official,component,embed,board])
})

for(const[name,edit]of[
 ['unreviewed publisher deployment',p=>{if(p.url===official)p.body=p.body.replace('about-us.B3DKfRMr.css','about-us.future.css')}],
 ['old component substituted in the new publisher',p=>{if(p.url===official)p.body=p.body.replace('Careers.pBQTnVGU.js','Careers.j26F8CzW.js')}],
 ['widget changed to another employer',p=>{if(p.url===component)p.body=p.body.replace('https://careers.kumaran.com','https://foreign.invalid')}],
 ['widget page scope changed',p=>{if(p.url===component)p.body=p.body.replace('page_name:"Careers"','page_name:"AdditionalCareers"')}],
 ['declared component altered',p=>{if(p.url===component)p.body+=';unknownRecruitingProgram()'}],
 ['declared loader altered',p=>{if(p.url===embed)p.body+=';unknownRecruitingProgram()'}],
 ['hidden additional frame',p=>{if(p.url===official)p.body=p.body.replace('</body>','<iframe hidden src="https://foreign.invalid/jobs"></iframe></body>')}],
 ['wrong successful component final URL',p=>{if(p.url===component)p.responseURL='https://foreign.invalid/Careers.js'}],
 ['component JSON masquerading as script',p=>{if(p.url===component)p.headers={'content-type':'application/json'}}],
])test('December18 rejects '+name+' before native enumeration',async()=>{
 const result=await prefix(edit);assert.ok(result.error);assert.notEqual(result.error,result.stop)
 assert.ok(!result.calls.includes(board))
 assert.match(result.error.message,/tuple changed|widget program changed|unexpected final URL|unexpected response MIME/)
})
