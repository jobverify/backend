import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {registerDeploymentTests} from '../../scraper-support/tests/fixtures/publisherDeployment20261208.js'

const load=name=>JSON.parse(gunzipSync(readFileSync(new URL(name,import.meta.url))))
const model=row=>({status:row.status,url:row.requestedURL,body:Buffer.from(row.bodyBase64,'base64').toString('utf8')})
registerDeploymentTests({source:'hanosoftwaresolutions',run,firstParty:false,
 fixture:load('./test-data/current-deployment-20261208.json.gz'),historical:load('./test-data/current-native-20261117.json.gz').originals,
 expectedModel:rows=>({root:model(rows[0]),lander:model(rows[1])})})
