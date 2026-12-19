import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {run} from './script.js'
import {registerDeploymentTests} from '../../scraper-support/tests/fixtures/publisherDeployment20261208.js'

const load=name=>JSON.parse(gunzipSync(readFileSync(new URL(name,import.meta.url))))
const body=row=>Buffer.from(row.bodyBase64,'base64').toString('utf8')
registerDeploymentTests({source:'d2c',run,firstParty:true,
 fixture:load('./test-data/current-deployment-20261208.json.gz'),historical:load('./test-data/current-native-20261117.json.gz').originals,
 expectedModel:rows=>({redirect:{status:rows[0].status,location:rows[0].headers.location,body:body(rows[0])},publisher:body(rows[1])})})
