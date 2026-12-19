import test from 'node:test'
import assert from 'node:assert/strict'
import {qualifyCurrentClarotyLocation as qualify} from './currentLocation20261219.js'
const tuples=[{name:'South Korea, Seoul',country:'KR',city:'Seoul',state:'Seoul Teukbyeol-si'},{name:'UAE, Dubai',country:'AE',city:'Dubai',state:'Dubai'}]
for(const tuple of tuples){
 test('Claroty exact current '+tuple.name+' native tuple is qualified',()=>assert.equal(qualify(tuple,tuple.country),true))
 for(const field of ['name','country','city','state'])test('Claroty one-field change to '+tuple.name+' '+field+' stays held',()=>assert.equal(qualify({...tuple,[field]:tuple[field]+' changed'},tuple.country),false))
}
for(const label of ['South Korea','UAE','Dubai','South Korea, Busan','UAE/Dubai','United Arab Emirates, Dubai','India!'])test('Claroty unreviewed current label '+label+' stays held',()=>assert.equal(qualify({name:label,country:'IN',city:'Bengaluru',state:'KA'},'IN'),false))
for(const foreign of ['Tokyo, Japan','Tokyo (Japan)','Tokyo / Japan','Tokyo—Japan','Tokyo[Japan]','Tokyo;Japan','Tokyo | Japan','New York (United States)','Dubai (United Arab Emirates)'])for(const field of ['city','state'])test('Claroty explicit written foreign '+field+' '+foreign+' contradicts typed India',()=>assert.equal(qualify({name:'India',country:'IN',city:'Bengaluru',state:'KA',[field]:foreign},'IN'),false))
for(const city of ['Bengaluru','Bengaluru (India)','India / Bengaluru','Japanpur','Indianapolis','Maharashtra'])test('Claroty written country test does not infer from '+city,()=>assert.equal(qualify({name:'India',country:'IN',city,state:'KA'},'IN'),true))
for(const [code,name]of [['IN','India'],['US','United States'],['KR','South Korea'],['AE','United Arab Emirates']])test('Claroty ordinary exact country label '+name+' retains qualification',()=>assert.equal(qualify({name,country:code,city:null,state:null},code),true))
for(const written of ['London (UK)','London (U.K.)','London [Ｕ．Ｋ．]','Seattle (US)','Seattle (U.S.A.)','Dubai (UAE)','Dubai (U.A.E.)','Dubai / Ｕ．Ａ．Ｅ．'])test('Claroty complete written foreign alias '+written+' contradicts India',()=>assert.equal(qualify({name:'India',country:'IN',city:written,state:'KA'},'IN'),false))
for(const written of ['Japan Nagar','New Zealand Road','United States Avenue','UK Nagar','UAE Road','Japanpur (India)'])test('Claroty country substring in ordinary place '+written+' stays uninferred',()=>assert.equal(qualify({name:'India',country:'IN',city:written,state:'KA'},'IN'),true))
