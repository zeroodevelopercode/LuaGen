import http from 'node:http'
import { createHash, createCipheriv, createDecipheriv, createSign, randomBytes, randomUUID, timingSafeEqual, scrypt as scryptCallback } from 'node:crypto'
import { promisify } from 'node:util'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import dns from 'node:dns/promises'
import { Client } from 'ssh2'
import { WebSocketServer } from 'ws'

const scrypt = promisify(scryptCallback)
const port = Number(process.env.PORT || 3001)
const dataDir = process.env.DATA_DIR || '/data'
const dataFile = path.join(dataDir, 'workspace.json')
const encryptionKey = Buffer.from(process.env.VPS_PLACER_ENCRYPTION_KEY || '', 'base64')
const allowedOrigins = new Set(['https://zelldacoder.my.id', 'https://www.zelldacoder.my.id', 'https://zeroodevelopercode.github.io', 'capacitor://localhost', 'http://localhost', 'https://localhost'])
const SESSION_DAYS = 30

if (encryptionKey.length !== 32) throw new Error('VPS_PLACER_ENCRYPTION_KEY must be a base64-encoded 32-byte key')

let store = { users: [], servers: [], sessions: [] }
let writeQueue = Promise.resolve()
const attempts = new Map()
const terminalTickets = new Map()
const activeTerminalSockets = new Map()
const metricNetworkSamples = new Map()
const MAX_TERMINALS_PER_USER = 4
const TERMINAL_TICKET_TTL = 30_000

async function loadStore() {
  await fs.mkdir(dataDir, { recursive: true })
  try {
    const parsed = JSON.parse(await fs.readFile(dataFile, 'utf8'))
    if (Array.isArray(parsed)) store = { users: [], servers: [], sessions: [] }
    else store = { users: parsed.users || [], servers: parsed.servers || [], sessions: parsed.sessions || [] }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    await fs.writeFile(dataFile, JSON.stringify(store), { mode: 0o600 })
  }
  store.sessions = store.sessions.filter(session => session.expiresAt > Date.now())
}

function saveStore() {
  writeQueue = writeQueue.then(async () => {
    const temp = dataFile + '.tmp'
    await fs.writeFile(temp, JSON.stringify(store), { mode: 0o600 })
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

async function readServerMetrics(record) {
  const host = await resolvePublicHost(record.host)
  const command = String.raw`LC_ALL=C
cpu=$(top -bn1 2>/dev/null | awk -F'[, ]+' '/Cpu\(s\)/ {for(i=1;i<=NF;i++) if($i=="id"){v=$(i-1);gsub(/[^0-9.]/,"",v);printf "%.1f",100-v;exit}}')
[ -n "$cpu" ] || cpu=0
mem=$(awk '/MemTotal:/ {t=$2} /MemAvailable:/ {a=$2} END {u=t-a; printf "%.1f %.1f %.1f",u/1024,t/1024,(u/t)*100}' /proc/meminfo)
set -- $mem
mem_used=$1; mem_total=$2; mem_percent=$3
disk=$(df -Pk / | awk 'NR==2 {gsub("%","",$5); printf "%.1f %.1f %s",$3/1024,$2/1024,$5}')
set -- $disk
disk_used=$1; disk_total=$2; disk_percent=$3
net=$(awk '{gsub(/:/," "); if($1!="lo" && $1!=""){rx+=$2;tx+=$10}} END {printf "%.0f %.0f",rx,tx}' /proc/net/dev)
set -- $net
printf '{"cpu":%s,"memoryUsedMb":%s,"memoryTotalMb":%s,"memoryPercent":%s,"diskUsedMb":%s,"diskTotalMb":%s,"diskPercent":%s,"networkRxBytes":%s,"networkTxBytes":%s}' "$cpu" "$mem_used" "$mem_total" "$mem_percent" "$disk_used" "$disk_total" "$disk_percent" "$1" "$2"` 
  return new Promise((resolve, reject) => {
    const client = new Client()
    let settled = false
    const finish = (error, result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      client.end()
      error ? reject(error) : resolve(result)
    }
    const timer = setTimeout(() => finish(new Error('Timeout membaca resource VPS.')), 22000)
    client.once('error', error => finish(error))
    client.once('ready', () => {
      client.exec(command, (error, stream) => {
        if (error) return finish(error)
        let output = ''
        stream.on('data', chunk => { output += chunk.toString() })
        stream.stderr.on('data', () => {})
        stream.once('close', code => {
          if (code !== 0) return finish(new Error('Perintah monitoring gagal dijalankan di VPS.'))
          try {
            const raw = JSON.parse(output.trim())
            const now = Date.now()
            const previous = metricNetworkSamples.get(record.id)
            const elapsed = previous ? Math.max(1, now - previous.time) / 1000 : 1
            const rxMbps = previous ? Math.max(0, (raw.networkRxBytes - previous.rx) * 8 / elapsed / 1_000_000) : 0
            const txMbps = previous ? Math.max(0, (raw.networkTxBytes - previous.tx) * 8 / elapsed / 1_000_000) : 0
            metricNetworkSamples.set(record.id, { rx: raw.networkRxBytes, tx: raw.networkTxBytes, time: now })
            finish(null, { cpu: Number(raw.cpu) || 0, memoryUsedMb: Number(raw.memoryUsedMb) || 0, memoryTotalMb: Number(raw.memoryTotalMb) || 0, memoryPercent: Number(raw.memoryPercent) || 0, diskUsedMb: Number(raw.diskUsedMb) || 0, diskTotalMb: Number(raw.diskTotalMb) || 0, diskPercent: Number(raw.diskPercent) || 0, networkRxMbps: rxMbps, networkTxMbps: txMbps, sampledAt: now })
          } catch { finish(new Error('Format data monitoring VPS tidak valid.')) }
        })
      })
    })
    client.connect({
      host, port: record.port, username: record.username, password: decryptSecret(record.secret), readyTimeout: 18000,
      hostVerifier: key => {
        const fingerprint = createHash('sha256').update(key).digest('base64')
        const expected = Buffer.from(record.hostKeyFingerprint || '')
        const actual = Buffer.from(fingerprint)
        return expected.length === actual.length && timingSafeEqual(expected, actual)
      }
    })
  })
}

function publicServer(server) {
  const { secret, userId, pendingFingerprint, ...safe } = server
  return { ...safe, hostKeyTrusted: Boolean(server.hostKeyFingerprint), hostKeyPending: Boolean(pendingFingerprint) }
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function shellQuote(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'"
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex')
}

function rateAllowed(req, res) {
  const key = req.socket.remoteAddress || 'unknown'
  const now = Date.now()
  const recent = (attempts.get(key) || []).filter(time => now - time < 60_000)
  if (recent.length >= 12) {
    send(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi sebentar.' })
    return false
  }
  recent.push(now)
  attempts.set(key, recent)
  return true
}

async function readBody(req, maxBytes = 16_384) {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > maxBytes) throw new Error('Request body too large')
  }
  return raw ? JSON.parse(raw) : {}
}

async function createSession(user) {
  const token = randomBytes(32).toString('base64url')
  store.sessions.push({ tokenHash: tokenHash(token), userId: user.id, expiresAt: Date.now() + SESSION_DAYS * 86400000 })
  await saveStore()
  return token
}

function findSession(req) {
  const header = req.headers.authorization || ''
  if (!header.startsWith('Bearer ')) return null
  const hash = tokenHash(header.slice(7))
  const session = store.sessions.find(item => item.tokenHash === hash && item.expiresAt > Date.now())
  return session ? store.users.find(user => user.id === session.userId) : null
}


let githubInstallationToken = ''
let githubInstallationTokenExpiresAt = 0

function base64url(value) {
  return Buffer.from(value).toString('base64url')
}

async function getGitHubInstallationToken() {
  if (githubInstallationToken && githubInstallationTokenExpiresAt > Date.now() + 60_000) return githubInstallationToken
  const appId = String(process.env.GITHUB_APP_ID || '')
  const installationId = String(process.env.GITHUB_APP_INSTALLATION_ID || '')
  const keyPath = process.env.GITHUB_APP_PRIVATE_KEY_PATH || '/etc/vps-placer/secrets/github-app.pem'
  if (!/^\d+$/.test(appId) || !/^\d+$/.test(installationId)) throw new Error('GitHub App belum dikonfigurasi di backend VpsX.')
  const privateKey = await fs.readFile(keyPath, 'utf8')
  const now = Math.floor(Date.now() / 1000)
  const unsigned = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + base64url(JSON.stringify({ iat: now - 30, exp: now + 540, iss: appId }))
  const signer = createSign('RSA-SHA256')
  signer.update(unsigned)
  signer.end()
  const jwt = unsigned + '.' + signer.sign(privateKey).toString('base64url')
  const response = await fetch('https://api.github.com/app/installations/' + installationId + '/access_tokens', {
    method: 'POST',
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + jwt, 'X-GitHub-Api-Version': '2022-11-28' }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.token) throw new Error(data.message || 'GitHub App gagal membuat installation token.')
  githubInstallationToken = data.token
  githubInstallationTokenExpiresAt = Date.parse(data.expires_at || '') || Date.now() + 50 * 60_000
  return githubInstallationToken
}

async function githubAppRequest(apiPath, options = {}) {
  const token = await getGitHubInstallationToken()
  const response = await fetch('https://api.github.com' + apiPath, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || 'GitHub API request gagal.')
    error.status = response.status
    throw error
  }
  return data
}

async function getGitHubInstallationRepositories() {
  const repositories = []
  for (let page = 1; page <= 10; page++) {
    const data = await githubAppRequest('/installation/repositories?per_page=100&page=' + page)
    const batch = data.repositories || []
    repositories.push(...batch)
    if (batch.length < 100) break
  }
  return repositories.map(item => ({
    id: item.id, name: item.name, full_name: item.full_name, private: item.private,
    default_branch: item.default_branch, html_url: item.html_url, description: item.description
  }))
}

async function requireGitHubRepository(owner, name) {
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(name)) {
    const error = new Error('Identitas repository tidak valid.')
    error.status = 400
    throw error
  }
  const fullName = owner + '/' + name
  const repositories = await getGitHubInstallationRepositories()
  const repository = repositories.find(item => item.full_name.toLowerCase() === fullName.toLowerCase())
  if (!repository) {
    const error = new Error('Repository belum diizinkan pada instalasi GitHub App VpsX.')
    error.status = 403
    throw error
  }
  return repository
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

async function probeTcp(host, port, timeoutMs = 7000) {
  const startedAt = Date.now()
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port })
    let settled = false
    const finish = (error) => {
      if (settled) return
      settled = true
      socket.destroy()
      if (error) {
        error.stage = 'tcp'
        reject(error)
      } else {
        resolve({ tcp: 'reachable', tcpMs: Date.now() - startedAt })
      }
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish())
    socket.once('timeout', () => {
      const error = new Error('TCP connection timed out')
      error.code = 'tcp_timeout'
      finish(error)
    })
    socket.once('error', finish)
  })
}

async function connectSsh(record) {
  const address = await resolvePublicHost(record.host)
  const tcp = await probeTcp(address, record.port)
  const password = decryptSecret(record.secret)
  return new Promise((resolve, reject) => {
    const client = new Client()
    let fingerprint = ''
    let hostKeyMismatch = false
    let settled = false
    const finish = (error, result) => {
      if (settled) return
      settled = true
      client.end()
      if (error && hostKeyMismatch) error.hostKeyMismatch = true
      if (error && !error.stage) error.stage = 'ssh-handshake'
      error ? reject(error) : resolve({ ...result, diagnostics: { ...tcp, ssh: result.authenticated ? 'authenticated' : 'host-key-received' } })
    }
    client.on('error', error => finish(error))
    client.on('ready', () => finish(null, { fingerprint, authenticated: true }))
    client.connect({
      host: address, port: record.port, username: record.username, password,
      readyTimeout: 20000,
      hostVerifier: key => {
        fingerprint = createHash('sha256').update(key).digest('base64')
        if (!record.hostKeyFingerprint) {
          // Fingerprint discovery must not depend on successful password authentication.
          // Return it as soon as the SSH server proves its host key during key exchange.
          setImmediate(() => finish(null, { fingerprint }))
          return true
        }
        const known = Buffer.from(record.hostKeyFingerprint)
        const current = Buffer.from(fingerprint)
        hostKeyMismatch = known.length !== current.length || !timingSafeEqual(known, current)
        return !hostKeyMismatch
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
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Cache-Control')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.writeHead(204).end()

  const url = new URL(req.url, 'http://localhost')
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/health' || url.pathname === '/api/health')) {
    return send(res, 200, { ok: true, service: 'vps-placer-api', status: 'online', auth: 'workspace', ssh: 'ready', storage: 'persistent' })
  }

  if (req.method === 'GET' && url.pathname === '/api/releases/latest') {
    try {
      const response = await fetch('https://api.github.com/repos/zeroodevelopercode/LuaGen/releases/tags/vpsx-latest', {
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'VpsX-Release-Checker'
        },
        signal: AbortSignal.timeout(12000)
      })
      const release = await response.json().catch(() => ({}))
      if (!response.ok) {
        return send(res, response.status === 404 ? 404 : 502, { error: release.message || 'GitHub belum dapat memberikan informasi rilis.' })
      }
      const apk = (release.assets || []).find(asset => asset.name === 'app-release.apk' && asset.browser_download_url)
      return send(res, 200, {
        id: release.id,
        tag_name: release.tag_name,
        name: release.name,
        body: release.body || '',
        published_at: release.published_at,
        html_url: release.html_url,
        assets: apk ? [{ name: apk.name, browser_download_url: apk.browser_download_url, size: apk.size, content_type: apk.content_type }] : []
      })
    } catch (error) {
      return send(res, 502, { error: 'Gagal menghubungi GitHub untuk memeriksa pembaruan.' })
    }
  }

  try {
    if (req.method === 'POST' && (url.pathname === '/api/auth/register' || url.pathname === '/api/auth/login')) {
      if (!rateAllowed(req, res)) return
      const body = await readBody(req)
      const email = String(body.email || '').trim().toLowerCase()
      const password = String(body.password || '')
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) return send(res, 400, { error: 'Alamat email tidak valid.' })
      if (password.length < 10 || password.length > 200) return send(res, 400, { error: 'Password akun minimal 10 karakter.' })
      let user = store.users.find(item => item.email === email)
      if (url.pathname.endsWith('/register')) {
        if (user) return send(res, 409, { error: 'Akun dengan email ini sudah terdaftar.' })
        const salt = randomBytes(16)
        const hash = await scrypt(password, salt, 64)
        user = { id: randomUUID(), email, salt: salt.toString('hex'), passwordHash: hash.toString('hex'), createdAt: new Date().toISOString() }
        store.users.push(user)
      } else {
        if (!user) return send(res, 401, { error: 'Email atau password salah.' })
        const hash = await scrypt(password, Buffer.from(user.salt, 'hex'), 64)
        const expected = Buffer.from(user.passwordHash, 'hex')
        if (hash.length !== expected.length || !timingSafeEqual(hash, expected)) return send(res, 401, { error: 'Email atau password salah.' })
      }
      const token = await createSession(user)
      return send(res, 200, { token, user: { id: user.id, email: user.email }, expiresIn: SESSION_DAYS * 86400 })
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
      const user = findSession(req)
      if (!user) return send(res, 401, { error: 'Sesi tidak valid.' })
      const token = req.headers.authorization.slice(7)
      store.sessions = store.sessions.filter(item => item.tokenHash !== tokenHash(token))
      await saveStore()
      return send(res, 200, { ok: true })
    }

    const user = findSession(req)
    if (!user) return send(res, 401, { error: 'Sesi berakhir. Silakan masuk kembali.' })


    if (req.method === 'GET' && url.pathname === '/api/github/repos') {
      const repositories = await getGitHubInstallationRepositories()
      return send(res, 200, { connected: repositories.length > 0, repositories })
    }

    const githubRoute = url.pathname.match(/^\/api\/github\/repos\/([^/]+)\/([^/]+)\/(branches|tree|file)$/)
    if (githubRoute) {
      const owner = decodeURIComponent(githubRoute[1])
      const repoName = decodeURIComponent(githubRoute[2])
      const action = githubRoute[3]
      const repository = await requireGitHubRepository(owner, repoName)
      const base = '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repoName)
      if (req.method === 'GET' && action === 'branches') {
        const data = await githubAppRequest(base + '/branches?per_page=100')
        return send(res, 200, { branches: data.map(item => ({ name: item.name })) })
      }
      if (req.method === 'GET' && action === 'tree') {
        const branch = String(url.searchParams.get('branch') || repository.default_branch)
        const data = await githubAppRequest(base + '/git/trees/' + encodeURIComponent(branch) + '?recursive=1')
        return send(res, 200, { tree: (data.tree || []).filter(item => item.type === 'blob').slice(0, 1500), truncated: Boolean(data.truncated) })
      }
      if (req.method === 'GET' && action === 'file') {
        const filePath = String(url.searchParams.get('path') || '')
        const branch = String(url.searchParams.get('branch') || repository.default_branch)
        if (!filePath || filePath.startsWith('/') || filePath.split('/').some(part => part === '..')) return send(res, 400, { error: 'Path file tidak valid.' })
        const encodedPath = filePath.split('/').map(encodeURIComponent).join('/')
        const data = await githubAppRequest(base + '/contents/' + encodedPath + '?ref=' + encodeURIComponent(branch))
        if (data.encoding !== 'base64' || typeof data.content !== 'string') return send(res, 415, { error: 'Format file tidak didukung editor.' })
        return send(res, 200, { path: filePath, sha: data.sha, content: Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8') })
      }
      if (req.method === 'PUT' && action === 'file') {
        const body = await readBody(req, 600_000)
        const filePath = String(body.path || '')
        const branch = String(body.branch || repository.default_branch)
        const content = String(body.content ?? '')
        const sha = String(body.sha || '')
        const message = String(body.message || 'Update from VpsX Cloud Studio').trim().slice(0, 200)
        if (!filePath || filePath.startsWith('/') || filePath.split('/').some(part => part === '..') || !sha || content.length > 500_000) return send(res, 400, { error: 'Data file tidak valid atau ukuran file terlalu besar.' })
        const encodedPath = filePath.split('/').map(encodeURIComponent).join('/')
        const data = await githubAppRequest(base + '/contents/' + encodedPath, {
          method: 'PUT',
          body: JSON.stringify({ message: message || 'Update from VpsX Cloud Studio', content: Buffer.from(content, 'utf8').toString('base64'), sha, branch })
        })
        return send(res, 200, { sha: data.content?.sha, commit: data.commit?.html_url })
      }
      return send(res, 405, { error: 'Method not allowed' })
    }

    if (req.method === 'POST' && url.pathname === '/api/terminal/poweroff') {
      const body = await readBody(req)
      const serverId = String(body.serverId || '')
      const sessionId = String(body.sessionId || '')
      if (!/^[0-9a-f-]{36}$/i.test(serverId) || !/^session-[a-zA-Z0-9-]{1,80}$/.test(sessionId)) return send(res, 400, { error: 'Identitas sesi terminal tidak valid.' })
      const record = store.servers.find(item => item.id === serverId && item.userId === user.id)
      if (!record) return send(res, 404, { error: 'Server tidak ditemukan.' })
      if (!record.hostKeyFingerprint) return send(res, 409, { error: 'Verifikasi host key VPS terlebih dahulu.' })
      const active = activeTerminalSockets.get(user.id + ':' + sessionId)
      const tmuxSession = active?.tmuxSession || ''
      const tmuxBase = 'vpsx_' + createHash('sha256').update(user.id + ':' + serverId + ':' + sessionId).digest('hex').slice(0, 24)
      const command = tmuxSession
        ? 'tmux send-keys -t ' + shellQuote(tmuxSession + ':0.0') + ' C-c'
        : 'for session in $(tmux list-sessions -F "#{session_name}" 2>/dev/null | grep -E "^' + tmuxBase + '(_|$)"); do tmux send-keys -t "$session" C-c; done'
      await new Promise((resolve, reject) => {
        const client = new Client()
        let output = ''
        let settled = false
        const finish = error => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          client.end()
          error ? reject(error) : resolve()
        }
        const timer = setTimeout(() => finish(new Error('Timeout saat menghentikan proses terminal.')), 20000)
        client.once('error', finish)
        client.once('ready', () => {
          client.exec(command, (error, remoteStream) => {
            if (error) return finish(error)
            remoteStream.on('data', chunk => { output += chunk.toString() })
            remoteStream.stderr.on('data', chunk => { output += chunk.toString() })
            remoteStream.once('close', code => {
              if (code === 0 || /no server running|no current session|can't find session|tmux:.*(not found|command not found)/i.test(output)) {
                if (/can't find session/i.test(output) && active) return finish(new Error('Sesi tmux terminal tidak ditemukan. Buka ulang terminal untuk membuat sesi baru.'))
                return finish(null)
              }
              finish(new Error('Proses tidak dapat dihentikan: ' + output.trim().slice(0, 140)))
            })
          })
        })
        resolvePublicHost(record.host).then(host => client.connect({
          host, port: record.port, username: record.username, password: decryptSecret(record.secret), readyTimeout: 20000,
          hostVerifier: key => {
            const fingerprint = createHash('sha256').update(key).digest('base64')
            const expected = Buffer.from(record.hostKeyFingerprint || '')
            const actual = Buffer.from(fingerprint)
            return expected.length === actual.length && timingSafeEqual(expected, actual)
          }
        })).catch(finish)
      })
      return send(res, 200, { ok: true, poweredOff: true, terminalKeptOpen: Boolean(active) })
    }

    if (req.method === 'POST' && url.pathname === '/api/terminal/ticket') {
      const body = await readBody(req)
      const serverId = String(body.serverId || '')
      const sessionId = String(body.sessionId || '')
      const repoFullName = String(body.repoFullName || '')
      const branch = String(body.branch || '')
      if (!/^[0-9a-f-]{36}$/i.test(serverId) || !/^session-[a-zA-Z0-9-]{1,80}$/.test(sessionId)) return send(res, 400, { error: 'Identitas sesi terminal tidak valid.' })
      const hasRepositoryContext = Boolean(repoFullName || branch)
      let repository = null
      if (hasRepositoryContext) {
        if (!/^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(repoFullName) || !branch || branch.length > 255 || /[\x00-\x1f\x7f]/.test(branch)) return send(res, 400, { error: 'Repository atau branch Cloud Studio tidak valid.' })
        repository = await requireGitHubRepository(...repoFullName.split('/'))
      }
      const record = store.servers.find(item => item.id === serverId && item.userId === user.id)
      if (!record) return send(res, 404, { error: 'Server tidak ditemukan.' })
      if (!record.hostKeyFingerprint) return send(res, 409, { error: 'Verifikasi host key VPS terlebih dahulu.' })
      const activeCount = [...activeTerminalSockets.values()].filter(item => item.userId === user.id).length
      if (activeCount >= MAX_TERMINALS_PER_USER) return send(res, 429, { error: 'Batas sesi terminal aktif tercapai.' })
      const ticket = randomBytes(32).toString('base64url')
      terminalTickets.set(tokenHash(ticket), { userId: user.id, serverId, sessionId, repoFullName: repository?.full_name || '', branch: repository ? branch : '', expiresAt: Date.now() + TERMINAL_TICKET_TTL })
      return send(res, 200, { ticket, expiresIn: TERMINAL_TICKET_TTL })
    }

    if (req.method === 'GET' && url.pathname === '/api/auth/me') {
      return send(res, 200, { user: { id: user.id, email: user.email } })
    }
    if (req.method === 'POST' && url.pathname === '/api/secrets/unlock') {
      if (!rateAllowed(req, res)) return
      const body = await readBody(req)
      const password = String(body.password || '')
      if (!password || password.length > 200) return send(res, 400, { error: 'Password akun wajib diisi.' })
      const salt = Buffer.from(user.salt, 'hex')
      const actual = await scrypt(password, salt, 64)
      const expected = Buffer.from(user.passwordHash, 'hex')
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return send(res, 401, { error: 'Password akun salah.' })
      const secrets = store.servers.filter(item => item.userId === user.id).map(item => ({
        id: item.id, name: item.name, host: item.host, port: item.port,
        username: item.username, password: decryptSecret(item.secret)
      }))
      return send(res, 200, { secrets })
    }
    const metricsMatch = url.pathname.match(/^\/api\/servers\/([0-9a-f-]+)\/metrics$/i)
    if (req.method === 'GET' && metricsMatch) {
      const record = store.servers.find(item => item.id === metricsMatch[1] && item.userId === user.id)
      if (!record) return send(res, 404, { error: 'Server tidak ditemukan.' })
      if (!record.hostKeyFingerprint) return send(res, 409, { error: 'Verifikasi host key VPS terlebih dahulu.' })
      try {
        const metrics = await readServerMetrics(record)
        return send(res, 200, { metrics })
      } catch (error) {
        console.warn('VPS metrics failed:', String(error.message || error).slice(0, 160))
        return send(res, 502, { error: 'Tidak dapat membaca resource VPS. Periksa koneksi SSH dan pastikan perintah top, awk, dan df tersedia.' })
      }
    }

    if (req.method === 'GET' && url.pathname === '/api/servers') {
      return send(res, 200, { servers: store.servers.filter(item => item.userId === user.id).map(publicServer) })
    }
    if (req.method === 'POST' && url.pathname === '/api/servers') {
      const body = await readBody(req)
      const name = String(body.name || '').trim()
      const host = String(body.host || '').trim()
      const username = String(body.username || '').trim()
      const password = String(body.password || '')
      const portNumber = Number(body.port || 22)
      const expiresAt = body.expiresAt ? String(body.expiresAt) : null
      if (expiresAt && (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt) || !Number.isFinite(Date.parse(expiresAt + 'T00:00:00Z')))) return send(res, 400, { error: 'Tanggal expired tidak valid.' })
      if (!name || name.length > 80) return send(res, 400, { error: 'Nama server wajib diisi (maksimal 80 karakter).' })
      if (!host || host.length > 253 || !username || username.length > 80) return send(res, 400, { error: 'Host atau username tidak valid.' })
      if (!password || password.length > 4096) return send(res, 400, { error: 'Password SSH wajib diisi dan maksimal 4096 karakter.' })
      if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) return send(res, 400, { error: 'Port tidak valid.' })
      await resolvePublicHost(host)
      const record = { id: randomUUID(), userId: user.id, name, host, port: portNumber, username, secret: encryptSecret(password), status: 'Not connected', createdAt: new Date().toISOString(), expiresAt, hostKeyFingerprint: null, pendingFingerprint: null }
      store.servers.push(record)
      await saveStore()
      return send(res, 201, { server: publicServer(record) })
    }

    const match = url.pathname.match(/^\/api\/servers\/([0-9a-f-]+)(?:\/(test|trust))?$/i)
    if (!match) return send(res, 404, { error: 'Endpoint not found' })
    const record = store.servers.find(item => item.id === match[1] && item.userId === user.id)
    if (!record) return send(res, 404, { error: 'Server tidak ditemukan.' })
    if (req.method === 'PATCH' && !match[2]) {
      const body = await readBody(req)
      const name = String(body.name ?? record.name).trim()
      const host = String(body.host ?? record.host).trim()
      const username = String(body.username ?? record.username).trim()
      const portNumber = Number(body.port ?? record.port)
      const password = body.password === undefined ? '' : String(body.password)
      const expiresAt = body.expiresAt === undefined ? (record.expiresAt || null) : (body.expiresAt ? String(body.expiresAt) : null)
      if (expiresAt && (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt) || !Number.isFinite(Date.parse(expiresAt + 'T00:00:00Z')))) return send(res, 400, { error: 'Tanggal expired tidak valid.' })
      if (!name || name.length > 80) return send(res, 400, { error: 'Nama server wajib diisi (maksimal 80 karakter).' })
      if (!host || host.length > 253 || !username || username.length > 80) return send(res, 400, { error: 'Host atau username tidak valid.' })
      if (password.length > 4096) return send(res, 400, { error: 'Password SSH maksimal 4096 karakter.' })
      if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) return send(res, 400, { error: 'Port tidak valid.' })
      await resolvePublicHost(host)
      const endpointChanged = host !== record.host || portNumber !== record.port
      const credentialsChanged = username !== record.username || Boolean(password)
      record.name = name
      record.host = host
      record.port = portNumber
      record.username = username
      record.expiresAt = expiresAt
      if (password) record.secret = encryptSecret(password)
      if (endpointChanged) {
        record.hostKeyFingerprint = null
        record.pendingFingerprint = null
      }
      if (endpointChanged || credentialsChanged) record.status = 'Not connected'
      await saveStore()
      return send(res, 200, { server: publicServer(record) })
    }
    if (req.method === 'DELETE' && !match[2]) {
      store.servers = store.servers.filter(item => item.id !== record.id)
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
          return send(res, 200, { ok: true, connected: true, trusted: false, fingerprint: result.fingerprint, diagnostics: result.diagnostics, message: 'Periksa fingerprint host SSH lalu setujui sebelum koneksi berikutnya.' })
        }
        record.status = 'Connected'
        record.lastConnectedAt = new Date().toISOString()
        await saveStore()
        return send(res, 200, { ok: true, connected: true, trusted: true, diagnostics: result.diagnostics, server: publicServer(record) })
      } catch (error) {
        record.status = 'Connection failed'
        await saveStore()
        const code = String(error.code || error.level || '').replace(/[^A-Z0-9_]/gi, '').slice(0, 40)
        const stage = error.stage || 'ssh'
        console.warn('SSH connection failed:', JSON.stringify({ stage, code: code || 'SSH_ERROR', hostKeyMismatch: Boolean(error.hostKeyMismatch), message: String(error.message || 'Unknown SSH error').slice(0, 180) }))
        if (error.hostKeyMismatch) return send(res, 502, { stage: 'host-key', error: 'Host key berbeda dari fingerprint yang sudah dipercaya. Koneksi ditolak.' })
        if (stage === 'tcp' && error.code === 'tcp_timeout') return send(res, 502, { stage, error: 'TCP timeout: port VPS tidak merespons dari Railway.' })
        if (stage === 'tcp' && error.code === 'ECONNREFUSED') return send(res, 502, { stage, error: 'TCP ditolak: tidak ada layanan yang menerima koneksi pada port ini.' })
        if (stage === 'tcp') return send(res, 502, { stage, error: 'Gagal menjangkau port VPS dari Railway.', code })
        if (error.code === 'clienttimeout') return send(res, 502, { stage: 'ssh-handshake', error: 'TCP tersambung, tetapi server tidak menyelesaikan SSH handshake. Periksa layanan SSH dan kompatibilitas protokol.' })
        if (/authentication|all configured authentication methods failed/i.test(error.message || '')) {
          return send(res, 502, { error: 'Autentikasi SSH gagal. Periksa username root dan password VPS.' })
        }
        if (/handshake|algorithm|key exchange|protocol/i.test(error.message || '')) {
          return send(res, 502, { error: `Handshake SSH gagal${code ? ` (${code})` : ''}. Periksa kompatibilitas SSH server dan port.` })
        }
        return send(res, 502, { error: `Koneksi SSH gagal${code ? ` (${code})` : ''}. Periksa host, port, dan akses SSH.` })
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
    const status = error.status || (/too large/i.test(error.message) ? 413 : /JSON|Unexpected token/i.test(error.message) ? 400 : 400)
    return send(res, status, { error: status === 413 ? 'Request body terlalu besar.' : error.message || 'Request tidak valid.' })
  }
})

await loadStore()
const websocketServer = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 })
server.on('upgrade', (req, socket, head) => {
  const origin = req.headers.origin
  if (origin && !allowedOrigins.has(origin)) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return }
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname !== '/api/terminal') { socket.write('HTTP/1.1 404 Not Found\r\n\r\n'); socket.destroy(); return }
  const ticket = String(url.searchParams.get('ticket') || '')
  const ticketKey = tokenHash(ticket)
  const grant = terminalTickets.get(ticketKey)
  terminalTickets.delete(ticketKey)
  if (!grant || grant.expiresAt < Date.now()) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return }
  websocketServer.handleUpgrade(req, socket, head, ws => websocketServer.emit('connection', ws, req, grant))
})

websocketServer.on('connection', (ws, req, grant) => {
  ws._socket?.setNoDelay?.(true)
  const record = store.servers.find(item => item.id === grant.serverId && item.userId === grant.userId)
  if (!record || !record.hostKeyFingerprint) { ws.close(1008, 'Server tidak tersedia atau host key belum diverifikasi'); return }
  const activeKey = grant.userId + ':' + grant.sessionId
  if (activeTerminalSockets.has(activeKey)) { ws.close(1008, 'Sesi terminal sudah terbuka'); return }
  const client = new Client()
  let stream = null
  let tmuxSessionName = ''
  let closed = false
  let heartbeatAlive = true
  let sshReady = false
  let syncWatcherPidPath = ''
  let syncTokenRefresh = null
  const heartbeat = setInterval(() => {
    if (ws.readyState !== 1) return
    if (!heartbeatAlive) { ws.terminate(); cleanup(); return }
    heartbeatAlive = false
    ws.ping()
  }, 25000)
  const cleanup = () => {
    if (closed) return
    closed = true
    clearInterval(heartbeat)
    if (syncTokenRefresh) clearInterval(syncTokenRefresh)
    activeTerminalSockets.delete(activeKey)
    try { stream?.close() } catch {}
    if (syncWatcherPidPath && sshReady) {
      const stopSync = 'if [ -f ' + shellQuote(syncWatcherPidPath) + ' ]; then kill "$(cat ' + shellQuote(syncWatcherPidPath) + ')" 2>/dev/null || true; rm -f ' + shellQuote(syncWatcherPidPath) + '; fi'
      client.exec(stopSync, () => { try { client.end() } catch {} })
    } else {
      try { client.end() } catch {}
    }
  }
  activeTerminalSockets.set(activeKey, {
    userId: grant.userId,
    ws,
    cleanup,
    get tmuxSession() { return tmuxSessionName }
  })
  ws.on('close', cleanup)
  ws.on('error', cleanup)
  ws.on('pong', () => { heartbeatAlive = true })
  client.on('error', error => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'error', message: String(error.message || 'Koneksi SSH gagal').slice(0, 180) }))
    cleanup()
    if (ws.readyState === 1) ws.close(1011, 'Koneksi SSH gagal')
  })
  client.on('ready', () => {
    client._sock?.setNoDelay?.(true)
    sshReady = true
    const tmuxBase = 'vpsx_' + createHash('sha256').update(grant.userId + ':' + grant.serverId + ':' + grant.sessionId).digest('hex').slice(0, 24)
    const tmuxSession = tmuxBase + (grant.repoFullName && grant.branch ? '_' + createHash('sha256').update(grant.repoFullName + ':' + grant.branch).digest('hex').slice(0, 10) : '')
    tmuxSessionName = tmuxSession
    const attach = (shell, persistent) => {
      stream = shell
      shell.on('data', data => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'output', data: data.toString('base64') })) })
      shell.stderr?.on('data', data => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'output', data: Buffer.from(data).toString('base64') })) })
      shell.on('close', () => { if (ws.readyState === 1) ws.close(1000, 'Terminal session closed'); cleanup() })
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'ready', username: record.username, persistent }))
    }
    const openRegularShell = workspacePath => {
      const workspaceQuoted = workspacePath ? shellQuote(workspacePath) : ''
      client.shell({ term: 'xterm-256color', cols: 100, rows: 30 }, (error, shell) => {
        if (error) {
          if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'error', message: 'Tidak dapat membuka shell SSH: ' + String(error.message || 'unknown error').slice(0, 140) }))
          cleanup()
          if (ws.readyState === 1) ws.close(1011, 'SSH shell unavailable')
          return
        }
        attach(shell, false)
        if (workspacePath) shell.write('cd ' + workspaceQuoted + '\n')
      })
    }
    const openTerminal = workspacePath => {
      const workspaceQuoted = workspacePath ? shellQuote(workspacePath) : ''
      client.exec('command -v tmux', (checkError, checkStream) => {
      if (checkError) return openRegularShell(workspacePath)
      let tmuxPath = ''
      checkStream.on('data', data => { tmuxPath += data.toString().trim() })
      checkStream.once('close', code => {
        if (code !== 0 || !tmuxPath) return openRegularShell(workspacePath)
        const tmuxCommand = 'if ! ' + tmuxPath + ' has-session -t ' + tmuxSession + ' 2>/dev/null; then ' + tmuxPath + ' new-session -d -s ' + tmuxSession + (workspacePath ? ' -c ' + workspaceQuoted : '') + '; fi && ' + tmuxPath + ' set-option -t ' + tmuxSession + ' status off && ' + tmuxPath + ' set-option -t ' + tmuxSession + ' window-size latest && ' + tmuxPath + ' attach-session -t ' + tmuxSession
        client.exec(tmuxCommand, { pty: { term: 'xterm-256color', cols: 100, rows: 30 } }, (error, shell) => {
          if (error) return openRegularShell(workspacePath)
          attach(shell, true)
        })
      })
    })
    }
    const prepareWorkspace = async () => {
      if (!grant.repoFullName || !grant.branch) return null
      const [owner, name] = grant.repoFullName.split('/')
      if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner || '') || !/^[A-Za-z0-9_.-]{1,100}$/.test(name || '')) {
        throw new Error('Identitas repository tidak valid.')
      }
      await requireGitHubRepository(owner, name)
      const token = await getGitHubInstallationToken()
      const home = await new Promise((resolve, reject) => {
        let output = ''
        client.exec('printf %s "$HOME"', (error, remoteStream) => {
          if (error) return reject(error)
          remoteStream.on('data', chunk => { output += chunk.toString() })
          remoteStream.once('close', code => code === 0 && output.startsWith('/') ? resolve(output.trim()) : reject(new Error('Tidak dapat membaca home directory VPS.')))
        })
      })
      const branchHash = createHash('sha256').update(grant.branch).digest('hex').slice(0, 10)
      const workspacePath = home + '/vpsx-workspaces/' + owner + '-' + name + '-' + branchHash
      const tokenPath = home + '/.vpsx-git-token'
      const credentialsPath = home + '/.vpsx-git-credentials'
      const askpassPath = home + '/.vpsx-git-askpass'
      const repositoryUrl = 'https://github.com/' + owner + '/' + name + '.git'
      const writeRemoteFile = (remotePath, contents, mode = 0o600) => new Promise((resolve, reject) => {
        client.sftp((error, sftp) => {
          if (error) return reject(error)
          const output = sftp.createWriteStream(remotePath, { mode })
          output.once('error', reject)
          output.once('close', resolve)
          output.end(contents)
        })
      })
      await new Promise((resolve, reject) => {
        client.exec('mkdir -p ' + shellQuote(home + '/vpsx-workspaces'), error => error ? reject(error) : resolve())
      })
      await writeRemoteFile(tokenPath, token + '\n')
      await writeRemoteFile(credentialsPath, 'https://x-access-token:' + token + '@github.com\n')
      await writeRemoteFile(askpassPath, '#!/bin/sh\ncase "$1" in\n  *Username*) printf "%s\\n" "x-access-token" ;;\n  *) cat ' + shellQuote(tokenPath) + ' ;;\nesac\n', 0o700)
      const command = [
        'set -e',
        'if [ ! -d ' + shellQuote(workspacePath + '/.git') + ' ]; then',
        '  if [ -e ' + shellQuote(workspacePath) + ' ]; then mv ' + shellQuote(workspacePath) + ' ' + shellQuote(workspacePath + '.legacy-' + randomBytes(4).toString('hex')) + '; fi',
        '  GIT_ASKPASS=' + shellQuote(askpassPath) + ' GIT_TERMINAL_PROMPT=0 git clone --branch ' + shellQuote(grant.branch) + ' --single-branch ' + shellQuote(repositoryUrl) + ' ' + shellQuote(workspacePath),
        'fi',
        'git -C ' + shellQuote(workspacePath) + ' remote set-url origin ' + shellQuote(repositoryUrl),
        'git -C ' + shellQuote(workspacePath) + ' config credential.helper ' + shellQuote('store --file=' + credentialsPath),
        'git -C ' + shellQuote(workspacePath) + ' config credential.useHttpPath false',
        '# Fetch and fast-forward are handled by the background watcher after the shell opens.'
      ].join('\n')
      await new Promise((resolve, reject) => {
        let output = ''
        client.exec(command, { timeout: 180000 }, (error, remoteStream) => {
          if (error) return reject(error)
          remoteStream.on('data', chunk => { output += chunk.toString() })
          remoteStream.stderr.on('data', chunk => { output += chunk.toString() })
          remoteStream.once('close', code => code === 0 ? resolve() : reject(new Error('Gagal menyiapkan Git workspace: ' + output.trim().slice(-220))))
        })
      })
      const syncId = createHash('sha256').update(grant.userId + ':' + grant.sessionId + ':' + grant.repoFullName + ':' + grant.branch).digest('hex').slice(0, 18)
      syncWatcherPidPath = home + '/.vpsx-sync-' + syncId + '.pid'
      const safeWorkspace = shellQuote(workspacePath)
      const safeBranch = shellQuote(grant.branch)
      const syncLoop = 'while :; do GIT_TERMINAL_PROMPT=0 git -C ' + safeWorkspace + ' fetch --quiet origin ' + safeBranch + ' && if [ -z "$(git -C ' + safeWorkspace + ' status --porcelain)" ]; then git -C ' + safeWorkspace + ' merge --ff-only --quiet origin/' + safeBranch + ' || true; fi; sleep 5; done'
      const launchSync = 'if [ -f ' + shellQuote(syncWatcherPidPath) + ' ]; then kill "$(cat ' + shellQuote(syncWatcherPidPath) + ')" 2>/dev/null || true; fi; nohup sh -c ' + shellQuote(syncLoop) + ' >/dev/null 2>&1 </dev/null & echo $! > ' + shellQuote(syncWatcherPidPath)
      await new Promise((resolve, reject) => client.exec(launchSync, error => error ? reject(error) : resolve()))
      syncTokenRefresh = setInterval(async () => {
        try {
          githubInstallationTokenExpiresAt = 0
          const freshToken = await getGitHubInstallationToken()
          await writeRemoteFile(credentialsPath, 'https://x-access-token:' + freshToken + '@github.com\n')
          await writeRemoteFile(tokenPath, freshToken + '\n')
        } catch (error) {
          console.error('Cloud Studio Git credential refresh failed:', String(error.message || error).slice(0, 160))
        }
      }, 45 * 60_000)
      syncTokenRefresh.unref?.()
      return workspacePath
    }
    prepareWorkspace().then(openTerminal).catch(error => {
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'error', message: String(error.message || 'Repository gagal disiapkan').slice(0, 220) }))
      cleanup()
      if (ws.readyState === 1) ws.close(1011, 'Repository workspace failed')
    })
  })
  ws.on('message', raw => {
    if (!stream || closed) return
    let message
    try { message = JSON.parse(raw.toString()) } catch { return }
    if (message.type === 'ping') { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'pong' })) }
    else if (message.type === 'input' && typeof message.data === 'string' && message.data.length <= 8192) stream.write(message.data)
    else if (message.type === 'resize') {
      const cols = Math.max(20, Math.min(300, Number(message.cols) || 100))
      const rows = Math.max(5, Math.min(120, Number(message.rows) || 30))
      stream.setWindow(rows, cols, 0, 0)
    }
  })
  resolvePublicHost(record.host).then(host => {
    if (closed) return
    client.connect({
      host, port: record.port, username: record.username, password: decryptSecret(record.secret), readyTimeout: 20000,
      keepaliveInterval: 10000, keepaliveCountMax: 6,
      hostVerifier: key => {
        const fingerprint = createHash('sha256').update(key).digest('base64')
        const expected = Buffer.from(record.hostKeyFingerprint || '')
        const actual = Buffer.from(fingerprint)
        return expected.length === actual.length && timingSafeEqual(expected, actual)
      }
    })
  }).catch(error => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'error', message: String(error.message || 'Host VPS tidak dapat dijangkau').slice(0, 180) }))
    cleanup()
    if (ws.readyState === 1) ws.close(1011, 'Host VPS tidak dapat dijangkau')
  })
})

setInterval(() => {
  const now = Date.now()
  for (const [key, ticket] of terminalTickets) if (ticket.expiresAt <= now) terminalTickets.delete(key)
}, 60_000).unref()

server.listen(port, '127.0.0.1', () => console.log(`VPS Placer API listening on ${port}; loaded ${store.servers.length} server profiles`))
