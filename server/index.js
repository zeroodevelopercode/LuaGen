import http from 'node:http'
import { createHash, createCipheriv, createDecipheriv, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import dns from 'node:dns/promises'
import { Client } from 'ssh2'

const port = Number(process.env.PORT || 3001)
const dataDir = process.env.DATA_DIR || '/data'
const dataFile = path.join(dataDir, 'servers.json')
const apiKey = process.env.VPS_PLACER_API_KEY || ''
const encryptionKey = Buffer.from(process.env.VPS_PLACER_ENCRYPTION_KEY || '', 'base64')
const allowedOrigins = new Set([
  'https://zeroodevelopercode.github.io',
  'https://app.codexinternational.web.id'
])

if (apiKey.length < 32) throw new Error('VPS_PLACER_API_KEY must be configured with at least 32 characters')
if (encryptionKey.length !== 32) throw new Error('VPS_PLACER_ENCRYPTION_KEY must be a base64-encoded 32-byte key')

let servers = []
let writeQueue = Promise.resolve()

async function loadStore() {
  await fs.mkdir(dataDir, { recursive: true })
  try {
    const raw = await fs.readFile(dataFile, 'utf8')
    const parsed = JSON.parse(raw)
    servers = Array.isArray(parsed) ? parsed : []
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    await fs.writeFile(dataFile, '[]', { mode: 0o600 })
  }
}

function saveStore() {
  writeQueue = writeQueue.then(async () => {
    const temp = dataFile + '.tmp'
    await fs.writeFile(temp, JSON.stringify(servers), { mode: 0o600 })
    await fs.rename(temp, dataFile)
  })
  return writeQueue
}

function encryptSecret(value) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return { iv: iv.toString('base64'), data: encrypted.toString('base64'), tag: cipher.getAuthTag().toString('base64') }
}

function decryptSecret(value) {
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey, Buffer.from(value.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(value.data, 'base64')), decipher.final()]).toString('utf8')
}

function publicServer(server) {
  const { secret, pendingFingerprint, ...safe } = server
  return { ...safe, hostKeyTrusted: Boolean(server.hostKeyFingerprint), hostKeyPending: Boolean(pendingFingerprint) }
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function authorized(req) {
  const header = req.headers.authorization || ''
  const supplied = header.startsWith('Bearer ') ? Buffer.from(header.slice(7)) : Buffer.alloc(0)
  const expected = Buffer.from(apiKey)
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

async function readBody(req) {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 16_384) throw new Error('Request body too large')
  }
  return raw ? JSON.parse(raw) : {}
}

function isPublicAddress(address) {
  const version = net.isIP(address)
  if (version === 4) {
    const p = address.split('.').map(Number)
    const [a, b] = p
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) ||
      (a === 203 && b === 0) || (a === 192 && b === 0))
  }
  if (version === 6) {
    const v = address.toLowerCase()
    return !(v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') ||
      v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') ||
      v.startsWith('feb') || v.startsWith('ff') || v.startsWith('::ffff:'))
  }
  return false
}

async function resolvePublicHost(host) {
  const value = host.trim().replace(/^\[|\]$/g, '')
  if (net.isIP(value)) {
    if (!isPublicAddress(value)) throw new Error('Host harus berupa alamat IP publik.')
    return value
  }
  if (!/^(?=.{1,253}$)[a-zA-Z0-9.-]+$/.test(value) || value.includes('..')) throw new Error('Format hostname tidak valid.')
  const records = await dns.lookup(value, { all: true, verbatim: true })
  const publicRecord = records.find(record => isPublicAddress(record.address))
  if (!publicRecord) throw new Error('Hostname tidak mengarah ke IP publik yang diizinkan.')
  return publicRecord.address
}

async function connectSsh(record) {
  const address = await resolvePublicHost(record.host)
  const password = decryptSecret(record.secret)
  return new Promise((resolve, reject) => {
    const client = new Client()
    let fingerprint = ''
    let settled = false
    const finish = (error, result) => {
      if (settled) return
      settled = true
      client.end()
      error ? reject(error) : resolve(result)
    }
    client.on('error', error => finish(error))
    client.on('ready', () => finish(null, { fingerprint }))
    client.connect({
      host: address,
      port: record.port,
      username: record.username,
      password,
      readyTimeout: 12000,
      hostVerifier: key => {
        fingerprint = createHash('sha256').update(key).digest('base64')
        if (!record.hostKeyFingerprint) return true
        const known = Buffer.from(record.hostKeyFingerprint)
        const current = Buffer.from(fingerprint)
        return known.length === current.length && timingSafeEqual(known, current)
      }
    })
  })
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'OPTIONS') return res.writeHead(204).end()
  const url = new URL(req.url, 'http://localhost')

  if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/api/health')) {
    return send(res, 200, { ok: true, service: 'vps-placer-api', status: 'online', ssh: 'ready', storage: 'persistent' })
  }
  if (req.method === 'GET' && url.pathname === '/') {
    return send(res, 200, { name: 'VPS Placer API', version: '0.2.0', endpoints: ['/api/servers', '/api/servers/:id/test', '/api/servers/:id/trust'] })
  }
  if (!url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Not found' })
  if (!authorized(req)) return send(res, 401, { error: 'Unauthorized' })

  try {
    if (req.method === 'GET' && url.pathname === '/api/servers') {
      return send(res, 200, { servers: servers.map(publicServer) })
    }

    if (req.method === 'POST' && url.pathname === '/api/servers') {
      const body = await readBody(req)
      const name = String(body.name || '').trim()
      const host = String(body.host || '').trim()
      const username = String(body.username || '').trim()
      const password = String(body.password || '')
      const portNumber = Number(body.port || 22)
      if (!name || name.length > 80) return send(res, 400, { error: 'Nama server wajib diisi (maksimal 80 karakter).' })
      if (!host || host.length > 253 || !username || username.length > 80) return send(res, 400, { error: 'Host atau username tidak valid.' })
      if (!password || password.length > 4096) return send(res, 400, { error: 'Password SSH wajib diisi dan maksimal 4096 karakter.' })
      if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) return send(res, 400, { error: 'Port tidak valid.' })
      await resolvePublicHost(host)
      const record = {
        id: randomUUID(), name, host, port: portNumber, username,
        secret: encryptSecret(password), status: 'Not connected',
        createdAt: new Date().toISOString(), hostKeyFingerprint: null, pendingFingerprint: null
      }
      servers.push(record)
      await saveStore()
      return send(res, 201, { server: publicServer(record) })
    }

    const match = url.pathname.match(/^\/api\/servers\/([0-9a-f-]+)(?:\/(test|trust))?$/i)
    if (!match) return send(res, 404, { error: 'Endpoint not found' })
    const record = servers.find(item => item.id === match[1])
    if (!record) return send(res, 404, { error: 'Server tidak ditemukan.' })

    if (req.method === 'DELETE' && !match[2]) {
      servers = servers.filter(item => item.id !== record.id)
      await saveStore()
      return send(res, 200, { ok: true })
    }

    if (req.method === 'POST' && match[2] === 'test') {
      try {
        const result = await connectSsh(record)
        if (!record.hostKeyFingerprint) {
          record.pendingFingerprint = result.fingerprint
          record.status = 'Awaiting host-key approval'
          await saveStore()
          return send(res, 200, { ok: true, connected: true, trusted: false, fingerprint: result.fingerprint, message: 'Periksa fingerprint host SSH lalu setujui sebelum koneksi berikutnya.' })
        }
        record.status = 'Connected'
        record.lastConnectedAt = new Date().toISOString()
        await saveStore()
        return send(res, 200, { ok: true, connected: true, trusted: true, server: publicServer(record) })
      } catch (error) {
        record.status = 'Connection failed'
        await saveStore()
        const message = /host key|signature|handshake/i.test(error.message) ? 'Host key tidak cocok. Koneksi ditolak.' : 'Koneksi SSH gagal. Periksa alamat, port, username, dan kredensial.'
        return send(res, 502, { error: message })
      }
    }

    if (req.method === 'POST' && match[2] === 'trust') {
      const body = await readBody(req)
      const supplied = String(body.fingerprint || '')
      const pending = String(record.pendingFingerprint || '')
      const a = Buffer.from(supplied)
      const b = Buffer.from(pending)
      if (!pending || a.length !== b.length || !timingSafeEqual(a, b)) return send(res, 400, { error: 'Fingerprint tidak cocok dengan hasil pemeriksaan terakhir.' })
      record.hostKeyFingerprint = pending
      record.pendingFingerprint = null
      await saveStore()
      return send(res, 200, { ok: true, hostKeyTrusted: true })
    }

    return send(res, 405, { error: 'Method not allowed' })
  } catch (error) {
    const status = /too large/i.test(error.message) ? 413 : /JSON|Unexpected token/i.test(error.message) ? 400 : 400
    return send(res, status, { error: status === 413 ? 'Request body terlalu besar.' : error.message || 'Request tidak valid.' })
  }
})

await loadStore()
server.listen(port, '0.0.0.0', () => {
  console.log(`VPS Placer API listening on ${port}; loaded ${servers.length} server profiles`)
})
