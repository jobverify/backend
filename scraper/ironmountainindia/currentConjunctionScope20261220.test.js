import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {registerHooks} from 'node:module'

globalThis.fetch=async()=>{throw Error('Synthetic Iron Mountain conjunction tests forbid network')}
const nativeURL=new URL('./currentNative20261219.js',import.meta.url).href
// Expose the real private validator only inside this isolated test process.
// Its complete source/imports/profile and the real HTML parser stay unchanged.
registerHooks({load(url,context,next){const loaded=next(url,context);if(url!==nativeURL)return loaded;return{...loaded,source:Buffer.from(loaded.source).toString('utf8')+'\nexport {validateDetail}\n'}}})
const {validateDetail}=await import(nativeURL),profile=JSON.parse(fs.readFileSync(new URL('./reviewedNative20261219.json',import.meta.url),'utf8'))
// Wholly synthetic full-field DTO: not a publisher packet or acquisition proof.
const base=Object.fromEntries(profile.nativeFullDetailFieldSets[0].map(key=>[key,null]))
const body='<p>Requisition J9999999 IND | Chennai | Responsibilities and requirements</p><p>'+('Synthetic software engineering experience and communication skills are required. '.repeat(5))+'</p>'
Object.assign(base,{guid:'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',reqid:'J9999999',id:'seo.joblisting.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',title:'Synthetic reviewer engineering role',title_exact:'Synthetic reviewer engineering role',title_slug:'synthetic-reviewer-engineering-role',company:'Iron Mountain',company_exact:'Iron Mountain',country:'India',country_exact:'India',country_short:'IND',country_short_exact:'IND',city:'Chennai',city_exact:'Chennai',city_slug:'chennai',location:'Chennai, IND',location_exact:'Chennai, IND',buid:17168,company_canonical_microsite:'http://ironmountain.jobs/',company_canonical_microsite_exact:'http://ironmountain.jobs/',all_locations:[],other:'{}',html_description:body,description:'Synthetic reviewer description',is_posted:false})
const siblings=Array.from({length:5},(_,i)=>({...structuredClone(base),guid:String(i+1).repeat(32),id:'seo.joblisting.'+String(i+1).repeat(32)}))
function check(paragraph,held){
 const dto=structuredClone(base);if(paragraph)dto.html_description+='<p>'+paragraph+'</p>'
 const original=structuredClone(dto),row=structuredClone(dto)
 if(held)assert.throws(()=>validateDetail(dto,row),/native criteria/)
 else{const result=validateDetail(dto,row);assert.deepEqual(result.nativeDetail,original);assert.notEqual(result.nativeDetail,dto)}
 assert.deepEqual(dto,original);assert.deepEqual(row,original)
 for(const sibling of siblings){const prior=structuredClone(sibling);assert.deepEqual(validateDetail(sibling,structuredClone(sibling)).nativeDetail,prior);assert.deepEqual(sibling,prior)}
}
test('synthetic full91-field healthy DTO and five siblings retain every field',()=>{assert.equal(Object.keys(base).length,91);assert.deepEqual(Object.keys(base).sort(),[...profile.nativeFullDetailFieldSets[0]].sort());check(null,false)})
for(const connector of [' and ',' &amp; ',' &#38; ',' &#x26; ',' & ',' ＆ ']){
 const cases=[
  [true,'This role is closed unless applicants reside in India'+connector+'must hold a UK residence permit.'],
  [true,'This role is closed unless applicants reside in India'+connector+'outside India.'],
  [true,'This role is closed unless applicants reside outside India'+connector+'in India.'],
  [false,'This role is closed unless applicants reside in India'+connector+'UK.'],
  [true,'This role is closed unless applicants reside in UK'+connector+'Canada.'],
  [false,'This role is closed to applicants residing in UK'+connector+'Canada.'],
  [true,'This role is closed to applicants residing in UK'+connector+'India.'],
  [false,'This role is closed to applicants residing outside India'+connector+'Canada.'],
 ]
 for(const[held,paragraph]of cases)test((held?'hold':'retain')+' full synthetic DTO: '+paragraph,()=>check(paragraph,held))
}
for(const[held,paragraph]of[
 [false,'This role is closed unless applicants reside in India or must hold a UK residence permit.'],
 [false,'This role is closed unless applicants reside in India or outside India.'],
 [false,'This role is closed unless applicants reside in India.'],
 [false,'This role is closed to applicants residing outside India.'],
 [false,'This role is closed to applicants who do not meet the required qualifications.'],
 [true,'This role is closed to applicants residing in Atlantis.'],
 [true,'This role is closed unless applicants meet the qualifications.'],
 [true,'This role is closed unless applicants reside in India to apply from UK.'],
 [false,'This role is closed unless applicants reside in India to apply.'],
 [false,'The engineering team supports research &amp; development.'],
 [false,'This role is not closed.'],
])test('neighbor '+(held?'hold':'retain')+': '+paragraph,()=>check(paragraph,held))
