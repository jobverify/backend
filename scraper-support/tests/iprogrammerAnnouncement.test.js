import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs/promises'
import {run} from '../../scraper/iprogrammersolutions/script.js'
import {readInventoryEvidence,isVerifiedEmptyEvidence} from '../utils/inventoryEvidence.js'
const root=new URL('./fixtures/iprogrammer-announcement/',import.meta.url),docs=Object.fromEntries(await Promise.all(['home','profile','shortlink','viewer'].map(async k=>[k,await fs.readFile(new URL(k+'.html',root),'utf8')]))),pdf=await fs.readFile(new URL('sdr.pdf',root));
const urls={home:'https://iprogrammer.com/',profile:'https://in.linkedin.com/company/iprogrammer-solutions',shortlink:'https://lnkd.in/djUmmYjJ',viewer:'https://drive.google.com/file/d/1anyX0AFPOePUuuVGh5wL2GAPaY1crle6/view?usp=sharing',pdf:'https://drive.usercontent.google.com/uc?id=1anyX0AFPOePUuuVGh5wL2GAPaY1crle6&export=download'};
const exercise=async({changes={},override,signal,parsePdf}={})=>run({now:()=> '2026-10-09T00:50:00Z',signal,parsePdf,fetchText:async()=>docs.home,fetchPage:async(url,options={})=>{const key=Object.keys(urls).find(k=>urls[k]===url);assert.ok(key,'Only exact published current authority: '+url);const result={status:200,url:key==='pdf'?'https://drive.usercontent.google.com/download?id=1anyX0AFPOePUuuVGh5wL2GAPaY1crle6&export=download':url,html:changes[key]??docs[key],bytes:key==='pdf'?pdf:undefined};return(await override?.(key,result,options))??result}});
test('iProgrammer current employer hiring announcement fetches and parses its fresh matching complete PDF JD into one partial Pune role',async()=>{const jobs=await exercise();assert.equal(jobs.length,1);const job=jobs[0];assert.equal(job.title,'Sales Development Representative');assert.equal(job.jobId,'iPro/HRD-TA/JD/2026/SDR/00');assert.equal(job.company,'Iprogrammer Solutions');assert.equal(job.location,'Pune');assert.equal(job.country,'India');assert.equal(job.applicationEmail,'darshanas@iprogrammer.co');assert.equal(job.applyUrl,job.sourceUrl);assert.match(job.jobDescription,/Preferred Skills/);assert.match(job.jobDescription,/Educational Qualification/);assert.ok(job.jobDescription.length>3000);assert.equal(job.sourceListingComplete,false);const evidence=readInventoryEvidence(jobs);assert.equal(evidence.status,'coverage-gap');assert.equal(evidence.listingComplete,false);assert.equal(evidence.reportedTotal,null);assert.equal(evidence.indiaFacetCount,null);assert.match(evidence.reason,/job-specific Pune/);assert.equal(isVerifiedEmptyEvidence(evidence),false)});

for(const [name,changes,pattern]of[
 ['foreign employer profile canonical',{profile:docs.profile.replace('https://www.linkedin.com/company/iprogrammer-solutions','https://www.linkedin.com/company/unrelated')},/profile identity/],
 ['foreign employer website',{profile:docs.profile.replaceAll('www%2Eiprogrammer%2Ecom','www%2Eunrelated%2Ecom')},/website binding/],
 ['foreign post author',{profile:docs.profile.replaceAll('"name":"iProgrammer Solutions"','"name":"Unrelated Employer"')},/employer author/],
 ['commented employer post',{profile:docs.profile.replace(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g,m=>'<!--'+m+'-->')},/announcement is missing/],
 ['stale hiring announcement',{profile:docs.profile.replaceAll('2026-10-03T04:31:50.130Z','2026-08-03T04:31:50.130Z')},/freshness/],
 ['future hiring announcement',{profile:docs.profile.replaceAll('2026-10-03T04:31:50.130Z','2026-10-10T04:31:50.130Z')},/freshness/],
 ['closed native hiring announcement',{profile:docs.profile.replaceAll('We’re Hiring | Sales Development Representative','We’re Hiring | Sales Development Representative - role closed')},/published hiring/],
 ['changed email intake',{profile:docs.profile.replaceAll('darshanas@iprogrammer.co','unrelated@example.com')},/email application changed/],
 ['Remote-only announcement workplace',{profile:docs.profile.replaceAll('Location: Pune | Work Mode','Location: Remote | Work Mode')},/workplace/],
 ['mixed foreign announcement workplace',{profile:docs.profile.replaceAll('Location: Pune | Work Mode','Location: Pune, United States | Work Mode')},/workplace/],
 ['changed employer published JD handoff',{shortlink:docs.shortlink.replaceAll('1anyX0AFPOePUuuVGh5wL2GAPaY1crle6','unrelated')},/same document/],
 ['changed native PDF viewer identity',{viewer:docs.viewer.replace('JD - SDR 1.pdf - Google Drive','Unrelated.pdf - Google Drive')},/viewer or download/],
 ['changed public PDF download authority',{viewer:docs.viewer.replaceAll('drive.usercontent.google.com','unrelated.example')},/viewer or download/],
])test('iProgrammer partial hiring announcement rejects '+name,async()=>await assert.rejects(exercise({changes}),pattern));
test('iProgrammer verifies full native PDF content rather than trusting unchanged title or saved JD text',async()=>{const {parseNativeAnnouncementPdf}=await import('../../scraper/iprogrammersolutions/script.js'),fresh=await parseNativeAnnouncementPdf(pdf);for(const [name,text]of[['country',fresh.replace(/Job\s+Location\s*:\s*Pune/,'Job Location: Pune, United States')],['requisition',fresh.replaceAll('iPro/HRD-TA/JD/2026/SDR/00','iPro/HRD-TA/JD/2026/SDR/99')],['title',fresh.replace('Position : Sales Development Representative (SDR)','Position : Unrelated Role')],['truncated',fresh.slice(0,800)]])await assert.rejects(exercise({parsePdf:async()=>text}),/fresh full native PDF/,name);await assert.rejects(exercise({override:(key,result)=>key==='pdf'?{...result,bytes:Buffer.from('not a PDF')}:undefined}),/bounded PDF/)})
test('iProgrammer does not use captured PDFs when native current document access fails',async()=>{const error=Object.assign(new Error('HTTP 403'),{status:403});await assert.rejects(exercise({override:key=>{if(key==='pdf')throw error}}),received=>received===error)})
test('iProgrammer rejects changed native publisher or PDF final authority',async()=>{for(const target of ['home','profile','shortlink','viewer','pdf'])await assert.rejects(exercise({override:(key,result)=>key===target?{...result,url:'https://unrelated.example/'}:undefined}),/final published authority/)})
test('iProgrammer preserves a changed announcement snapshot as failure',async()=>{let n=0;await assert.rejects(exercise({override:(key,result)=>key==='profile'&&++n===2?{...result,html:result.html.replaceAll('2026-10-03T04:31:50.130Z','2026-10-03T04:32:50.130Z')}:undefined}),/changed during PDF verification/)})
test('iProgrammer propagates caller cancellation into fresh PDF parsing and stops subsequent requests',async()=>{const controller=new AbortController(),error=new Error('Caller cancelled');await assert.rejects(exercise({signal:controller.signal,override:(key,_result,options)=>{assert.equal(options.signal,controller.signal);if(key==='pdf')controller.abort(error)}}),received=>received===error);const {parseNativeAnnouncementPdf}=await import('../../scraper/iprogrammersolutions/script.js');await assert.rejects(parseNativeAnnouncementPdf(pdf,{signal:controller.signal}),received=>received===error)})

test('iProgrammer accepts both currently observed exact company canonicals for the same employer',async()=>{const jobs=await exercise({changes:{profile:docs.profile.replace('href="https://www.linkedin.com/company/iprogrammer-solutions"','href="https://in.linkedin.com/company/iprogrammer-solutions"')}});assert.equal(jobs.length,1);assert.equal(jobs[0].sourceListingComplete,false)})

test('iProgrammer transport follows the exact declared PDF redirect after the employer chain', async () => {
 const finalPdf = 'https://drive.usercontent.google.com/download?id=1anyX0AFPOePUuuVGh5wL2GAPaY1crle6&export=download'
 const seen = []
 const jobs = await run({ now: () => '2026-10-09T00:50:00Z', fetchImpl: async (url, options) => {
  const key = url === finalPdf ? 'download' : Object.keys(urls).find(name => urls[name] === url)
  assert.ok(key, 'Only native current authority: ' + url)
  assert.ok(options.signal instanceof AbortSignal)
  assert.deepEqual([options.method, options.redirect, options.credentials], ['GET', 'manual', 'omit'])
  seen.push(key)
  const response = key === 'pdf' ? new Response(null, { status: 302, headers: { location: finalPdf } })
   : new Response(key === 'download' ? pdf : docs[key])
  return Object.defineProperty(response, 'url', { value: url })
 } })
 assert.equal(jobs.length, 1)
 assert.deepEqual(seen, ['home', 'profile', 'shortlink', 'viewer', 'pdf', 'download', 'profile'])
 assert.equal(jobs[0].sourceListingComplete, false)
})

test('iProgrammer rejects a foreign redirect wrapper that copies the employer target query',async()=>{const profile=docs.profile.replace(/https:\/\/www\.linkedin\.com\/redir\/redirect\?url=http%3A%2F%2Fwww%2Eiprogrammer%2Ecom/g,'https://other.example/redir?url=http%3A%2F%2Fwww%2Eiprogrammer%2Ecom');await assert.rejects(exercise({changes:{profile}}),/website binding/)})
test('iProgrammer rejects inert text/script JD handoffs when the current active employer-linked anchor changes',async()=>{const shortlink=docs.shortlink.replace(/(<a[^>]*data-tracking-control-name="external_url_click"[^>]*href=")[^"]+"/g,'$1https://unrelated.example/"')+'<script>const note="'+urls.viewer+'"</script>';await assert.rejects(exercise({changes:{shortlink}}),/same document/)})
