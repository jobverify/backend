import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import mongoose from 'mongoose'

Object.assign(process.env, {
  NODE_ENV: 'test', PAYMENT_PROVIDER: 'razorpay', JWT_SECRET: 'health-tests-only-secret-at-least-32-characters',
  CORS_ORIGIN: 'https://app.jobverify.test',
})
const { createApp } = await import('../src/app.js')

test('health reports process status and uptime without a database connection', async () => {
  const server = createApp().listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/health`)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const body = await response.json()
    assert.equal(body.status, 'ok')
    assert.equal(Number.isSafeInteger(body.uptimeSeconds), true)
    assert.ok(body.uptimeSeconds >= 0)
    assert.equal(Number.isFinite(Date.parse(body.timestamp)), true)
    assert.equal(mongoose.connection.readyState, 0)
    assert.deepEqual(Object.keys(body).sort(), ['status', 'timestamp', 'uptimeSeconds'])
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
})
