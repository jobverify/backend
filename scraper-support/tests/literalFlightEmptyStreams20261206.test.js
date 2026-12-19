import assert from 'node:assert/strict'
import test from 'node:test'
import {readLiteralFlightRecords} from '../utils/kulaFlight.js'
const frame=text=>'<script>self.__next_f.push('+JSON.stringify([1,text])+')</script>'
const options={allowEmptyAsyncStreams:true}

test('an explicitly allowed completed empty async stream remains opaque beside job models',()=>{
 const records=readLiteralFlightRecords(frame('14:X\n0:{"jobs":[{"id":"test-post"}]}\n14:C\n'),options)
 assert.equal(records.get('14').kind,'empty-async-stream')
 assert.equal(records.get('14').value,undefined)
 assert.deepEqual(records.get('0').value,{jobs:[{id:'test-post'}]})
})
test('existing callers continue to reject duplicate stream rows by default',()=>{
 assert.throws(()=>readLiteralFlightRecords(frame('14:X\n14:C\n')),/conflicting record/)
})
for(const [name,text] of [
 ['unclosed stream','14:X\n'],
 ['close before open','14:C\n'],
 ['reopened stream','14:X\n14:X\n14:C\n'],
 ['repeated close','14:X\n14:C\n14:C\n'],
 ['stream item pretending to be job facts','14:X\n14:{"jobs":[{"id":"not-a-snapshot"}]}\n14:C\n'],
 ['nonempty terminal value','14:X\n14:C{"jobs":[]}\n'],
 ['model overwritten by stream','14:{"jobs":[]}\n14:X\n14:C\n'],
 ['text overwritten by stream','14:T1,a14:X\n14:C\n'],
])test('empty-stream support rejects '+name,()=>{
 assert.throws(()=>readLiteralFlightRecords(frame(text),options),error=>error.name==='KulaFlightContractError')
})
