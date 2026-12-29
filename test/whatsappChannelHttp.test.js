import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import User from '../src/models/User.js';

Object.assign(process.env,{NODE_ENV:'test',JWT_SECRET:'whatsapp-channel-test-secret-at-least-32-characters',CORS_ORIGIN:'http://localhost:5173'});
delete process.env.WAHA_BASE_URL; delete process.env.WAHA_API_KEY;
const { createApp } = await import('../src/app.js');

test('WhatsApp publishing requires admin authentication and CSRF and keeps provider credentials server-side', {timeout:90_000},async t=>{
  const mongo=await MongoMemoryReplSet.create({binary:{version:'8.2.6',downloadDir:fileURLToPath(new URL('../.cache/mongodb-binaries/',import.meta.url))},replSet:{count:1}});
  t.after(async()=>{await mongoose.disconnect();await mongo.stop();});
  await mongoose.connect(mongo.getUri());
  const admin=await User.create({email:'wa-admin@example.test',role:'admin',isVerified:true});
  const member=await User.create({email:'wa-member@example.test',isVerified:true});
  const server=createApp().listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(r=>server.close(r)));
  const base=`http://127.0.0.1:${server.address().port}`;
  const csrf=await fetch(`${base}/api/auth/csrf-token`);
  const csrfCookie=csrf.headers.get('set-cookie').split(';')[0];const token=(await csrf.json()).token;
  const request=async(user,method='GET',path='',body,secure=true)=>{
    const cookie=user?`jobverify_token=${jwt.sign({id:String(user._id)},process.env.JWT_SECRET)}`:'';
    const r=await fetch(`${base}/api/admin/whatsapp-channel${path}`,{method,headers:{origin:'http://localhost:5173',
      cookie:[cookie,secure?csrfCookie:''].filter(Boolean).join('; '),'content-type':'application/json',...(secure?{'x-csrf-token':token}:{})},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {response:r,body:await r.json()};
  };
  const draft={enabled:false,channelId:'',time:'18:00',limit:20};
  for(const [method,path,body] of [['GET',''],['PUT','',draft],['POST','/publish',{}]]){
    assert.equal((await request(null,method,path,body)).response.status,401);
    assert.equal((await request(member,method,path,body)).response.status,403);
  }
  const initial=await request(admin);assert.equal(initial.response.status,200);
  assert.match(initial.response.headers.get('cache-control'),/no-store/);
  assert.equal(initial.body.data.configured,false);
  assert.equal(initial.body.data.settings.enabled,false);
  assert.equal((await request(admin,'PUT','',draft,false)).response.status,403);
  assert.equal((await request(admin,'PUT','',draft)).response.status,200);
  assert.equal((await request(admin,'PUT','',{...draft,apiKey:'do-not-store'})).response.status,400);
  assert.equal((await request(admin,'POST','/publish',{text:'arbitrary message',channelId:'123@c.us'})).response.status,400);
  assert.equal((await request(admin,'POST','/publish',{})).response.status,503);
  assert.doesNotMatch(JSON.stringify(initial.body),/claimToken|claimExpiresAt|WAHA_API_KEY/);
});
