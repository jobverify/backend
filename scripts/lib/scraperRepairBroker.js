import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { chmod, lstat, mkdtemp, realpath, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { TextDecoder } from 'node:util'

import { createRepairFetch } from './scraperRepairHttp.js'

const MAX_PROTOCOL_BYTES = 128 * 1024
const MAX_REQUEST_BYTES = 64 * 1024
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024
const MAX_PROTOCOL_REQUESTS = 240
const PREFIX = 'scraper-repair-broker-'
const ALLOWED_HEADERS = new Set(['content-type', 'content-length', 'host', 'connection', 'transfer-encoding'])
const SAFE_RESPONSE_HEADERS = new Set(['content-type', 'location', 'retry-after'])

function brokerError(message) {
  const error = new Error(message)
  error.name = 'RepairBrokerError'
  return error
}

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function secretName(name) {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()
  return /(?:^|[^a-z0-9])(?:authorization|proxy_authorization|cookie|cookies|set_cookie|token|key|secret|password|passwd|pwd|passphrase|session|sessionid|credentials?|signature|auth|jwt|csrf|xsrf|apikey|accesstoken|refreshtoken|idtoken|clientsecret|csrftoken|xsrftoken)(?:$|[^a-z0-9])/.test(words)
}

function requestBody(request) {
  const declared = request.headers['content-length']
  if (declared !== undefined && (!/^\d+$/.test(declared) || Number(declared) > MAX_PROTOCOL_BYTES)) {
    return Promise.reject(brokerError('Broker request byte limit exceeded.'))
  }
  return new Promise((resolve, reject) => {
    const chunks = []
    let bytes = 0
    const finish = (error) => {
      request.off('data', data)
      request.off('end', end)
      request.off('error', failed)
      request.off('aborted', aborted)
      if (error) { request.pause(); reject(error) }
      else resolve(Buffer.concat(chunks, bytes))
    }
    const data = (chunk) => {
      bytes += chunk.length
      if (bytes > MAX_PROTOCOL_BYTES) finish(brokerError('Broker request byte limit exceeded.'))
      else chunks.push(chunk)
    }
    const end = () => finish()
    const failed = () => finish(brokerError('Broker request stream failed.'))
    const aborted = () => finish(brokerError('Broker request was aborted.'))
    request.on('data', data)
    request.once('end', end)
    request.once('error', failed)
    request.once('aborted', aborted)
  })
}

function protocolRequest(value) {
  if (!record(value) || Object.keys(value).sort().join(',') !== 'body,contentType,method,url'
    || typeof value.url !== 'string' || value.url.length > 16384
    || typeof value.method !== 'string' || value.method.length > 64
    || (value.body !== null && (typeof value.body !== 'string' || Buffer.byteLength(value.body) > MAX_REQUEST_BYTES))
    || (value.contentType !== null && (typeof value.contentType !== 'string' || value.contentType.length > 256))) {
    throw brokerError('Invalid broker fetch protocol.')
  }
  return value
}

async function responseDetails(response) {
  const bodyNull = response.body === null
  const bytes = bodyNull ? Buffer.alloc(0) : Buffer.from(await response.arrayBuffer())
  if (bytes.length > 1024 * 1024) throw brokerError('Broker response byte limit exceeded.')
  return {
    status: response.status, statusText: response.statusText,
    headers: Object.fromEntries([...response.headers].filter(([name]) => SAFE_RESPONSE_HEADERS.has(name))),
    url: response.url, redirected: response.redirected, bodyNull, bodyBase64: bytes.toString('base64'),
  }
}

async function removeDirectory(directory, temporaryRoot) {
  if (path.dirname(directory) !== temporaryRoot || !path.basename(directory).startsWith(PREFIX)) {
    throw brokerError('Broker cleanup escaped its temporary root.')
  }
  const stat = await lstat(directory)
  if (!stat.isDirectory() || stat.isSymbolicLink() || await realpath(directory) !== directory) {
    throw brokerError('Broker cleanup directory changed identity.')
  }
  await rm(directory, { recursive: true, force: true })
}

/** The host retains replay state outside the candidate's process and mounts. */
export async function startRepairBroker({ packets } = {}) {
  const replay = createRepairFetch({ mode: 'replay', packets })
  const packetCount = replay.packets.length
  const temporaryRoot = await realpath(os.tmpdir())
  const directory = await mkdtemp(path.join(temporaryRoot, PREFIX))
  const socketPath = process.platform === 'win32'
    ? `\\\\.\\pipe\\scraper-repair-${randomUUID()}` : path.join(directory, 'replay.sock')
  let failure
  let pending = 0
  let requests = 0
  let connections = 0
  let closePromise
  const sockets = new Set()
  const waitingForHeaders = new Set()
  const poison = (message) => { failure ||= message }
  const server = http.createServer(async (request, response) => {
    waitingForHeaders.delete(request.socket)
    pending++
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      pending--
    }
    response.once('finish', finish)
    response.once('close', () => {
      if (!response.writableFinished) poison('Broker request was aborted before response completion.')
      finish()
    })
    request.once('aborted', () => poison('Broker request was aborted.'))
    request.on('error', () => poison('Broker request stream failed.'))
    const send = (status, value) => {
      let body = JSON.stringify(value)
      if (Buffer.byteLength(body) > MAX_RESPONSE_BYTES) {
        poison('Broker response byte limit exceeded.')
        status = 500
        body = JSON.stringify({ error: { name: 'RepairBrokerError', message: 'Broker response byte limit exceeded.' } })
      }
      response.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), connection: 'close' })
      response.end(body)
      // Replay processing has finished once the complete bounded response has
      // been queued. Pipe clients can receive it before Node emits 'finish'.
      finish()
    }
    try {
      if (++requests > MAX_PROTOCOL_REQUESTS) throw brokerError('Broker request count limit exceeded.')
      if (request.method !== 'POST' || !['/fetch', '/failure'].includes(request.url)
        || request.headers['content-type'] !== 'application/json'
        || Object.keys(request.headers).some((name) => !ALLOWED_HEADERS.has(name))) {
        throw brokerError('Unsupported broker endpoint or protocol headers.')
      }
      const bytes = await requestBody(request)
      let value
      try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
      catch { throw brokerError('Invalid broker protocol JSON.') }
      if (request.url === '/failure') {
        poison('Client reported a failed or unsupported replay request.')
        send(200, { acknowledged: true })
        return
      }
      const details = protocolRequest(value)
      const init = { method: details.method, headers: details.contentType === null ? {} : { 'content-type': details.contentType } }
      if (details.body !== null) init.body = details.body
      let result
      try { result = await replay.fetch(details.url, init) }
      catch (error) {
        // A recorded upstream rejection is a faithful replay. Mismatches and
        // unexpected errors are already retained by the trusted replay state.
        send(200, { error: { name: error.name, message: error.message } })
        return
      }
      send(200, { response: await responseDetails(result) })
    } catch {
      poison('Broker protocol or request processing failed.')
      if (!response.headersSent && !response.destroyed) {
        send(400, { error: { name: 'RepairBrokerError', message: 'Broker protocol request rejected.' } })
      } else response.destroy()
    }
  })
  server.requestTimeout = 10000
  server.headersTimeout = 5000
  server.keepAliveTimeout = 1000
  server.maxRequestsPerSocket = 1
  server.on('connection', (socket) => {
    sockets.add(socket)
    waitingForHeaders.add(socket)
    socket.once('close', () => {
      sockets.delete(socket)
      if (waitingForHeaders.delete(socket)) poison('Broker connection closed before a complete request.')
    })
    socket.setTimeout(10000, () => {
      poison('Broker connection timed out.')
      socket.destroy()
    })
    if (++connections > MAX_PROTOCOL_REQUESTS) {
      poison('Broker connection count limit exceeded.')
      socket.destroy()
    }
  })
  server.on('dropRequest', () => poison('Broker connection attempted extra requests.'))
  server.on('clientError', (_error, socket) => {
    poison('Malformed or incomplete broker HTTP protocol.')
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
    else socket.destroy()
  })
  server.on('error', () => poison('Broker server failed.'))
  try {
    await chmod(directory, 0o777)
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(socketPath, () => { server.off('error', reject); resolve() })
    })
    if (process.platform !== 'win32') await chmod(socketPath, 0o666)
  } catch (error) {
    server.close()
    await removeDirectory(directory, temporaryRoot)
    throw error
  }
  return {
    directory, socketPath,
    assertComplete() {
      if (failure) throw brokerError(`Broker failed: ${failure}`)
      if (pending || waitingForHeaders.size) throw brokerError('Broker requests are pending; replay is incomplete.')
      if (!packetCount) throw brokerError('An empty packet archive cannot prove replay completion.')
      replay.assertComplete()
    },
    close() {
      closePromise ||= (async () => {
        for (const socket of sockets) socket.destroy()
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
        await removeDirectory(directory, temporaryRoot)
      })()
      return closePromise
    },
  }
}

function brokerCall(socketPath, route, value) {
  const body = JSON.stringify(value)
  if (Buffer.byteLength(body) > MAX_PROTOCOL_BYTES) return Promise.reject(brokerError('Client protocol body byte limit exceeded.'))
  return new Promise((resolve, reject) => {
    const request = http.request({ socketPath, path: route, method: 'POST', agent: false,
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, (response) => {
      const chunks = []
      let bytes = 0
      response.on('data', (chunk) => {
        bytes += chunk.length
        if (bytes > MAX_RESPONSE_BYTES) response.destroy(brokerError('Client response byte limit exceeded.'))
        else chunks.push(chunk)
      })
      response.once('error', reject)
      response.once('aborted', () => reject(brokerError('Broker response was aborted.')))
      response.once('end', () => {
        if (response.statusCode !== 200) { reject(brokerError('Broker protocol request failed.')); return }
        try { resolve(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes)))) }
        catch { reject(brokerError('Broker response was invalid JSON.')) }
      })
    })
    request.once('error', reject)
    request.setTimeout(10000, () => request.destroy(brokerError('Broker client request timed out.')))
    request.end(body)
  })
}

async function clientBody(request) {
  if (request.body === null) return null
  const reader = request.body.getReader()
  const chunks = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_REQUEST_BYTES) throw brokerError('Client request body byte limit exceeded.')
      chunks.push(Buffer.from(value))
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, bytes))
  } catch (error) {
    try { await reader.cancel() } catch { /* Preserve the original body failure. */ }
    throw error
  } finally { reader.releaseLock() }
}

function restoredResponse(details) {
  if (!record(details) || !record(details.headers) || Object.keys(details.headers).some((name) => !SAFE_RESPONSE_HEADERS.has(name))
    || typeof details.bodyNull !== 'boolean' || typeof details.bodyBase64 !== 'string'
    || typeof details.url !== 'string' || typeof details.redirected !== 'boolean'
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(details.bodyBase64)) {
    throw brokerError('Broker response protocol was invalid.')
  }
  const bytes = Buffer.from(details.bodyBase64, 'base64')
  if (bytes.length > 1024 * 1024 || bytes.toString('base64') !== details.bodyBase64 || (details.bodyNull && bytes.length)) {
    throw brokerError('Broker response encoding or byte limit was invalid.')
  }
  const response = new Response(details.bodyNull ? null : bytes, { status: details.status, statusText: details.statusText, headers: details.headers })
  Object.defineProperties(response, { url: { value: details.url }, redirected: { value: details.redirected } })
  return response
}

/** Client completion is advisory; only the separate host broker can attest it. */
export function createBrokerFetch({ socketPath } = {}) {
  if (typeof socketPath !== 'string' || !socketPath || socketPath.includes('\0')) throw brokerError('A valid broker socket path is required.')
  let pending = 0
  let failure = false
  const fetch = async (input, init) => {
    pending++
    let reported = false
    try {
      const request = new Request(input, init)
      if (request.credentials === 'include') throw brokerError('Credential-bearing client request rejected.')
      for (const [name, value] of request.headers) {
        if (secretName(name) || /^\s*(?:bearer|basic)\s+\S/i.test(value)) throw brokerError('Credential-bearing client header rejected.')
      }
      const result = await brokerCall(socketPath, '/fetch', { url: request.url, method: request.method,
        body: await clientBody(request), contentType: request.headers.get('content-type') })
      if (record(result?.error) && typeof result.error.name === 'string' && typeof result.error.message === 'string') {
        reported = true
        if (['RepairFetchError', 'RepairBrokerError'].includes(result.error.name)) failure = true
        const error = new Error(result.error.message)
        error.name = result.error.name
        throw error
      }
      return restoredResponse(result?.response)
    } catch (error) {
      if (!reported) {
        failure = true
        try { await brokerCall(socketPath, '/failure', { failed: true }) } catch { /* Unused host packets still prevent completion. */ }
      }
      throw error
    } finally { pending-- }
  }
  return { fetch, packets: [], assertComplete() {
    if (failure) throw brokerError('Client replay request failed.')
    if (pending) throw brokerError('Client replay requests remain pending.')
  } }
}
