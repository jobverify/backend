import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readListing,readRole} from './nativeModels.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/criteria-headings-20261220.json.gz',import.meta.url))))
const original=fixture.packets[1].bodyText
const row=readListing(fixture.packets[0].bodyText).rows.find(r=>r.requestedURL===fixture.packets[1].url)
assert.ok(row)
const headings=['Role Purpose and Organisational Impact','Scope of the Role','Required Knowledge, Skills and Capabilities','Education and Experience','Key Accountabilities']
const changed=(before,after)=>{const text=original.replace(before,after);assert.notEqual(text,original);return text}

test('Adidas preserves current native criteria headings without treating them as extra role identities',()=>{
 for(const p of fixture.packets){assert.equal(p.status,200);assert.equal(createHash('sha256').update(p.bodyText).digest('hex'),p.bodySHA256)}
 const role=readRole(original,row)
 assert.equal(row.title,'Senior Manager - GBS DTC Operations')
 assert.equal(role.fields.title,row.title);assert.equal(role.fields.adcode,'553289')
 assert.equal(role.canonical,'https://jobs.adidas-group.com/job/Chennai-Senior-Manager-GBS-DTC-Operations-TN/1466585533/')
 for(const heading of headings){assert.ok(role.fields.description.includes(heading));assert.ok(role.criteriaText.includes(heading))}
 assert.ok(role.criteriaText.includes(role.fields.description))
})

test('Adidas still rejects conflicting native title and canonical identity',()=>{
 assert.throws(()=>readRole(changed('Senior Manager - GBS DTC Operations Job Details','Different Role Job Details'),row),/title\/employer mismatch/)
 assert.throws(()=>readRole(changed('rel="canonical" href="'+row.sourceUrl,'rel="canonical" href="'+row.sourceUrl.replace('1466585533','9999999999')),row),/canonical role identity mismatch/)
 assert.throws(()=>readRole(changed('class="rtltextaligneligible">Senior Manager - GBS DTC Operations','class="rtltextaligneligible">Different Role'),row),/ambiguous native title/)
})

test('Adidas still rejects extra identity headings outside the native criteria property',()=>{
 const text=changed('<section class="box-diversity">','<section class="box-diversity"><h1>Unbound role heading</h1>')
 assert.throws(()=>readRole(text,row),/visible own role title mismatch/)
})

test('Adidas still rejects hidden criteria and ambiguous description properties',()=>{
 assert.throws(()=>readRole(changed('<h1 style="margin:18.0pt','<h1 hidden style="margin:18.0pt'),row),/hidden.*criteria/)
 assert.throws(()=>readRole(changed('<section class="box-diversity">','<section class="box-diversity"><span data-careersite-propertyid="description">Another description.</span>'),row),/ambiguous native description/)
})
