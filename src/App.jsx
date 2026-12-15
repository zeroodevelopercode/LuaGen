import { useEffect, useMemo, useRef, useState } from 'react'
import CloudStudio from './modules/cloud-studio/CloudStudio'
import './modules/cloud-studio/cloud-studio.css'
import { registerPlugin, Capacitor } from '@capacitor/core'
import { Terminal as XTerminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import {
  Activity, Bell, ChevronRight, CircleHelp, Cpu, Database, Folder, HardDrive, Github,
  Plus, Power, Search, Server, Settings, ShieldCheck, Terminal, Wifi, X,
  MoreHorizontal, Gauge, Cloud, LockKeyhole, Eye, EyeOff, LogOut, LoaderCircle, Menu,
  Check, AlertCircle, Mail, ArrowRight, Info, Trash2, CalendarClock, KeyRound, Copy, Download, RefreshCw, Clock3, PackageCheck, Code2
} from 'lucide-react'

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const APP_VERSION = import.meta.env.VITE_APP_VERSION || '0.1.3'
const nav = [
  { id: 'servers', label: 'VPS', icon: Server },
  { id: 'overview', label: 'Info VPS', icon: Activity }
]

async function apiRequest(path, { token, ...options } = {}) {
  const response = await fetch(API_URL + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(options.headers || {})
    }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Permintaan gagal. Periksa koneksi lalu coba lagi.')
  return data
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = await apiRequest('/api/auth/' + (mode === 'register' ? 'register' : 'login'), {
        method: 'POST', body: JSON.stringify({ email, password })
      })
      await onAuthenticated(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return <main className="auth-screen">
    <form className="auth-panel" onSubmit={submit}>
      <div className="auth-mark"><img src="/vpsx-icon.svg" alt="VpsX"/></div>
      <h1>{mode === 'login' ? 'Selamat datang kembali' : 'Buat akun'}</h1>
      <p>{mode === 'login' ? 'Masuk untuk mengakses daftar VPS milikmu.' : 'Daftar untuk mulai mengelola server secara pribadi.'}</p>
      <label>Email<input type="email" autoComplete="email" required placeholder="nama@email.com" value={email} onChange={e => setEmail(e.target.value)}/></label>
      <label>Password akun<div className="auth-password"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={10} required placeholder="Minimal 10 karakter" value={password} onChange={e => setPassword(e.target.value)}/><button type="button" onClick={() => setShowPassword(v => !v)} aria-label="Tampilkan atau sembunyikan password">{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>
      {error && <div className="auth-error"><AlertCircle size={16}/>{error}</div>}
      <button className="btn primary auth-submit" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin"/> : <LockKeyhole size={16}/>} {busy ? 'Memproses...' : mode === 'login' ? 'Masuk' : 'Buat akun'}</button>
      <button className="auth-switch" type="button" onClick={() => {setMode(v => v === 'login' ? 'register' : 'login');setError('')}}>{mode === 'login' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}</button>
    </form>
  </main>
}

function AddServer({ onAdd }) {
  const [form, setForm] = useState({ name: '', host: '', port: '22', username: 'root', secret: '' })
  const [showSecret, setShowSecret] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onAdd({ name: form.name, host: form.host, port: Number(form.port), username: form.username, password: form.secret })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return <section className="add-server-page">
    <form className="add-server-form" onSubmit={submit}>
      <label>Nama server<input required maxLength={80} placeholder="Contoh: VPS Production" value={form.name} onChange={e => update('name', e.target.value)}/></label>
      <div className="field-row"><label>IP address / Host<input required inputMode="url" placeholder="203.0.113.10" value={form.host} onChange={e => update('host', e.target.value)}/></label><label className="port-field">Port<input required type="number" min="1" max="65535" value={form.port} onChange={e => update('port', e.target.value)}/></label></div>
      <label>SSH username<input required autoCapitalize="none" autoComplete="username" placeholder="root" value={form.username} onChange={e => update('username', e.target.value)}/></label>
      <label>SSH password<div className="password-input-wrap"><input required type={showSecret ? 'text' : 'password'} autoComplete="new-password" placeholder="Masukkan SSH password" value={form.secret} onChange={e => update('secret', e.target.value)}/><button type="button" className="password-toggle" aria-label={showSecret ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setShowSecret(value => !value)}>{showSecret ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>
      {error && <div className="auth-error"><AlertCircle size={16}/>{error}</div>}
      <div className="add-server-actions"><button className="btn primary" type="submit" disabled={busy}>{busy ? <LoaderCircle size={16} className="spin"/> : <Check size={16}/>} {busy ? 'Menyimpan...' : 'Simpan server'} <ChevronRight size={16}/></button></div>
    </form>
  </section>
}

function PageHeader({ title, icon: Icon, active, search, onSearchChange, toolsMenuOpen, toolsMenuClosing, onToggleTools, onNavigateTool, onDeleteServer, onEditServer, onBack, onInfo, onSecrets, onSignOut, onCloudConnect, cloudStudioWorkspace, cloudStudioSidebarOpen, cloudStudioTerminalOpen, cloudStudioPoweringOff, onCloudPowerOff, onCloudBack, onCloudToggleSidebar, onTerminalSwipe, onTerminalDrag, terminalDragX = 0, terminalDragging = false, terminalRevealSide = 'right', terminalReveal = false }) {
  const [shown, setShown] = useState(title)
  const [previous, setPrevious] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  useEffect(() => {
    if (title === shown) return
    setPrevious(shown)
    setShown(title)
    setSearchOpen(false)
    const timer = window.setTimeout(() => setPrevious(''), 340)
    return () => window.clearTimeout(timer)
  }, [title])
  const canSearch = active === 'servers'
  const canShowTools = active === 'overview'
  const isMonitoring = active === 'monitoring'
  const isTerminal = active === 'terminal' || active === 'terminal-list'
  const touchStart = useRef(null)
  return <header style={terminalReveal ? { transform: `translate3d(${terminalDragging ? terminalDragX : 0}px,0,0)`, transition: terminalDragging ? 'none' : undefined, animation: terminalDragging ? 'none' : undefined } : undefined} className={`server-floating-header${searchOpen && canSearch ? ' header-search-open' : ''}${terminalReveal ? ' terminal-header-reveal terminal-header-from-' + terminalRevealSide : ''}`} onTouchStart={event => { if (isTerminal) { touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; onTerminalDrag?.('start', 0) } }} onTouchMove={event => { if (!isTerminal || !touchStart.current) return; const dx = event.touches[0].clientX - touchStart.current.x; const dy = event.touches[0].clientY - touchStart.current.y; if (Math.abs(dx) > Math.abs(dy) * 1.1) onTerminalDrag?.('move', dx) }} onTouchEnd={event => { if (!isTerminal || !touchStart.current) return; const dx = event.changedTouches[0].clientX - touchStart.current.x; const dy = event.changedTouches[0].clientY - touchStart.current.y; if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.15) onTerminalSwipe?.(dx > 0 ? 'right' : 'left'); onTerminalDrag?.('end', dx); touchStart.current = null }}>
    <div className="server-header-default">
      {active === 'cloudStudio' && cloudStudioWorkspace ? <button className={cloudStudioSidebarOpen ? 'header-tools-trigger is-open' : 'header-tools-trigger'} type="button" aria-label="Buka daftar file repository" aria-expanded={cloudStudioSidebarOpen} onClick={onCloudToggleSidebar}><Menu size={21}/></button> : <span className="server-header-icon"><Icon size={21} strokeWidth={2}/></span>}
      <div className="server-header-title" aria-live="polite">
        {previous && <span key={previous + '-out'} className="header-title-out">{previous}</span>}
        <span key={shown + '-in'} className="header-title-in">{shown}</span>
      </div>
      {canSearch ? <button className="header-search-trigger" type="button" aria-label="Cari server" onClick={() => setSearchOpen(true)}><Search size={20}/></button> : canShowTools ? <button className={toolsMenuOpen ? 'header-tools-trigger is-open' : 'header-tools-trigger'} type="button" aria-label="Buka menu fitur VPS" aria-expanded={toolsMenuOpen} onClick={onToggleTools}><span/><span/><span/></button> : active === 'appInfo' ? <div className="app-info-header-actions"><button className="header-key-trigger" type="button" aria-label="Secret Library" title="Secret Library" onClick={onSecrets}><KeyRound size={20}/></button><button className="header-logout-trigger" type="button" aria-label="Logout" title="Logout" onClick={onSignOut}><LogOut size={19}/></button></div> : active === 'cloudStudio' ? (cloudStudioWorkspace ? <div className="cloud-studio-header-actions">{cloudStudioTerminalOpen && <button className="cloud-terminal-power" type="button" aria-label="Matikan proses terminal" title="Matikan proses terminal" onClick={onCloudPowerOff} disabled={cloudStudioPoweringOff}><Power size={19}/></button>}<button className="monitoring-back" type="button" aria-label="Kembali ke repository" onClick={onCloudBack}><ChevronRight size={21}/></button></div> : <button className="cloud-connect-trigger" type="button" aria-label="Connect GitHub" title="Connect GitHub" onClick={onCloudConnect}><Github size={19}/></button>) : (isMonitoring || isTerminal) ? <div className="terminal-header-actions">{active === 'terminal' && <button className="terminal-info-trigger" type="button" aria-label="Info sesi" onClick={onInfo}><Info size={19}/></button>}<button className="monitoring-back" type="button" aria-label="Kembali" onClick={onBack}><ChevronRight size={21}/></button></div> : <span className="server-header-right" aria-hidden="true"/>}
    </div>
    {canSearch && <div className="server-header-search">
      <span className="header-search-icon"><Search size={20}/></span>
      <input autoFocus={searchOpen} aria-label="Cari server" placeholder="Cari server..." value={search} onChange={e => onSearchChange(e.target.value)}/>
      <button className="header-search-close" type="button" aria-label="Tutup pencarian" onClick={() => {setSearchOpen(false);onSearchChange('')}}><X size={19}/></button>
    </div>}
    {canShowTools && toolsMenuOpen && <div className={toolsMenuClosing ? 'header-tools-menu is-closing' : 'header-tools-menu'} aria-label="Fitur VPS">
      <button type="button" onClick={() => onNavigateTool('terminal')}><Terminal size={18}/><span><strong>Terminal</strong><small>SSH command line</small></span><ChevronRight size={16}/></button>
      <button type="button" onClick={() => onNavigateTool('files')}><Folder size={18}/><span><strong>File Manager</strong><small>Kelola file server</small></span><ChevronRight size={16}/></button>
      <button type="button" onClick={() => onNavigateTool('monitoring')}><Gauge size={18}/><span><strong>Monitoring</strong><small>Resource & aktivitas</small></span><ChevronRight size={16}/></button>
      <button className="header-tools-delete" type="button" onClick={onDeleteServer}><Trash2 size={18}/><span><strong>Delete VPS</strong><small>Hapus VPS dari workspace</small></span><ChevronRight size={16}/></button>
      <button className="header-tools-edit" type="button" onClick={onEditServer}><Settings size={18}/><span><strong>Edit Configuration</strong><small>Ubah detail koneksi SSH</small></span><ChevronRight size={16}/></button>
    </div>}
  </header>
}

function MetricCard({ icon: Icon, label, value, unit = '', sub, points = [] }) {
  const samples = points.length ? points : [0, 0]
  const min = Math.min(...samples, 0)
  const max = Math.max(...samples, 1)
  const range = Math.max(1, max - min)
  const path = samples.map((sample, index) => {
    const x = samples.length < 2 ? 0 : index / (samples.length - 1) * 300
    const y = 66 - ((sample - min) / range) * 54
    return (index ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
  }).join(' ')
  return <div className="metric-card">
    <div className="metric-card-top"><span className="metric-icon"><Icon size={17}/></span><span>{label}</span><i/></div>
    <div className="metric-card-value">{value}<small>{unit}</small></div>
    <div className="metric-card-sub">{sub}</div>
    <svg className="metric-sparkline" viewBox="0 0 300 76" preserveAspectRatio="none" aria-label={label + ' history'}><path d={path}/></svg>
  </div>
}

function LiveTerminal({ token, serverId, sessionId, themeName, fontSize, onThemeChange, onFontChange, onConnectionChange }) {
  const hostRef = useRef(null)
  const terminalRef = useRef(null)
  const socketRef = useRef(null)
  const fitRef = useRef(null)
  const [connection, setConnection] = useState('connecting')
  const [hasOutput, setHasOutput] = useState(false)
  const [selectionVisible, setSelectionVisible] = useState(false)
  const [ctrlArmed, setCtrlArmed] = useState(false)
  const [shiftArmed, setShiftArmed] = useState(false)
  const selectionTimer = useRef(null)
  const ctrlRef = useRef(false)
  const shiftRef = useRef(false)
  useEffect(() => { onConnectionChange?.(connection) }, [connection, onConnectionChange])
  const themes = {
    midnight: { background: '#101318', foreground: '#dce5f3', cursor: '#f1f4fa', selectionBackground: '#ffffff', selectionForeground: '#111318', black: '#111318', red: '#f07178', green: '#a6cc8b', yellow: '#e5c07b', blue: '#82aaff', magenta: '#c792ea', cyan: '#89ddff', white: '#dce5f3', brightBlack: '#697386', brightRed: '#ff8b92', brightGreen: '#b8e09d', brightYellow: '#f2d28f', brightBlue: '#9bbcff', brightMagenta: '#d9a8ff', brightCyan: '#a4e8ff', brightWhite: '#ffffff' },
    graphite: { background: '#17191d', foreground: '#e2e2e2', cursor: '#ffffff', selectionBackground: '#ffffff', selectionForeground: '#111318', black: '#17191d', red: '#e06c75', green: '#98c379', yellow: '#e5c07b', blue: '#61afef', magenta: '#c678dd', cyan: '#56b6c2', white: '#dcdfe4', brightBlack: '#5c6370', brightRed: '#e06c75', brightGreen: '#98c379', brightYellow: '#e5c07b', brightBlue: '#61afef', brightMagenta: '#c678dd', brightCyan: '#56b6c2', brightWhite: '#ffffff' },
    paper: { background: '#f4f1e9', foreground: '#282828', cursor: '#282828', selectionBackground: '#ffffff', selectionForeground: '#111318', black: '#282828', red: '#b33a3a', green: '#447a42', yellow: '#9a6b16', blue: '#315d9b', magenta: '#82549b', cyan: '#347f83', white: '#e8e3d8', brightBlack: '#77736a', brightRed: '#c64b4b', brightGreen: '#5d9659', brightYellow: '#b58327', brightBlue: '#4777b5', brightMagenta: '#9869b2', brightCyan: '#46999d', brightWhite: '#ffffff' }
  }
  useEffect(() => {
    if (!hostRef.current) return
    const terminal = new XTerminal({ cursorBlink: true, cursorStyle: 'bar', fontFamily: '"JetBrains Mono", "SFMono-Regular", Consolas, monospace', fontSize: Math.min(Number(fontSize) || 12, 11), lineHeight: 1.2, scrollback: 5000, convertEol: true, allowProposedApi: true, theme: themes[themeName] || themes.midnight })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.open(hostRef.current)
    terminal.onSelectionChange(() => {
      clearTimeout(selectionTimer.current)
      const selected = terminal.getSelection()
      if (selected) selectionTimer.current = window.setTimeout(() => setSelectionVisible(Boolean(terminal.getSelection())), 500)
      else setSelectionVisible(false)
    })
    terminalRef.current = terminal
    fitRef.current = fit
    const resize = () => { try { fit.fit(); const ws = socketRef.current; if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'resize', cols: terminal.cols, rows: terminal.rows })) } catch {} }
    const observer = new ResizeObserver(resize)
    observer.observe(hostRef.current)
    const viewport = window.visualViewport
    const syncViewport = () => {
      requestAnimationFrame(() => {
        if (hostRef.current && viewport) {
          const wrap = hostRef.current.closest('.live-terminal-wrap')
          const keyboardInset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
          if (wrap) {
            wrap.style.height = viewport.height + 'px'
            wrap.style.transform = 'translateY(' + viewport.offsetTop + 'px)'
            wrap.style.setProperty('--terminal-keyboard-inset', keyboardInset + 'px')
          }
        }
        resize()
        terminal.scrollToBottom()
      })
    }
    viewport?.addEventListener('resize', syncViewport)
    viewport?.addEventListener('scroll', syncViewport)
    const connect = async () => {
      try {
        const data = await apiRequest('/api/terminal/ticket', { token, method: 'POST', body: JSON.stringify({ serverId, sessionId }) })
        const socket = new WebSocket(API_URL.replace(/^http/, 'ws') + '/api/terminal?ticket=' + encodeURIComponent(data.ticket))
        socketRef.current = socket
        socket.addEventListener('open', resize)
        socket.addEventListener('message', event => {
          let message
          try { message = JSON.parse(event.data) } catch { return }
          if (message.type === 'ready') { terminal.focus() }
          else if (message.type === 'output') { setHasOutput(true); setConnection('connected'); const binary = atob(message.data); const bytes = Uint8Array.from(binary, char => char.charCodeAt(0)); terminal.write(new TextDecoder().decode(bytes)) }
          else if (message.type === 'error') terminal.write('\r\n\x1b[31m' + String(message.message || 'SSH error') + '\x1b[0m\r\n')
        })
        socket.addEventListener('close', () => setConnection('disconnected'))
        socket.addEventListener('error', () => setConnection('error'))
        terminal.onData(data => {
          terminal.scrollToBottom()
          if (ctrlRef.current && data.length === 1) data = String.fromCharCode(data.toUpperCase().charCodeAt(0) & 31)
          else if (shiftRef.current && data === '\t') data = '\x1b[Z'
          ctrlRef.current = false; shiftRef.current = false
          setCtrlArmed(false); setShiftArmed(false)
          if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'input', data }))
        })
        terminal.onResize(({ cols, rows }) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'resize', cols, rows })) })
      } catch (error) { setConnection('error'); terminal.writeln('\x1b[31m' + String(error.message || 'Tidak dapat membuat koneksi SSH') + '\x1b[0m') }
    }
    resize()
    connect()
    return () => { clearTimeout(selectionTimer.current); observer.disconnect(); viewport?.removeEventListener('resize', syncViewport); viewport?.removeEventListener('scroll', syncViewport); try { socketRef.current?.close() } catch {}; terminal.dispose(); terminalRef.current = null; fitRef.current = null }
  }, [token, serverId, sessionId])
  useEffect(() => { if (terminalRef.current) { terminalRef.current.options.fontSize = fontSize; terminalRef.current.options.theme = themes[themeName] || themes.midnight; fitRef.current?.fit() } }, [fontSize, themeName])
  const sendTerminalKey = key => {
    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) return
    const arrows = {'↑':'A','↓':'B','→':'C','←':'D'}
    let data = key
    if (arrows[key]) {
      const modifier = 1 + (shiftRef.current || shiftArmed ? 1 : 0) + (ctrlRef.current || ctrlArmed ? 4 : 0)
      data = (modifier === 1 ? '\x1b[' : '\x1b[1;' + modifier) + arrows[key]
    } else if (key === 'ESC') data = '\x1b'
    else if (key === 'TAB') data = '\t'
    else if ((ctrlRef.current || ctrlArmed) && key.length === 1) data = String.fromCharCode(key.toUpperCase().charCodeAt(0) & 31)
    socket.send(JSON.stringify({type:'input',data}))
    ctrlRef.current = false; shiftRef.current = false
    setCtrlArmed(false); setShiftArmed(false)
    terminalRef.current?.focus()
  }
  const copySelection = async () => {
    const selected = terminalRef.current?.getSelection() || ''
    if (!selected) return
    try { await navigator.clipboard.writeText(selected); setSelectionVisible(false); terminalRef.current?.clearSelection() } catch {}
  }
  const pasteClipboard = async () => {
    try {
      const value = await navigator.clipboard.readText()
      const socket = socketRef.current
      if (value && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({type:'input',data:value}))
      setSelectionVisible(false); terminalRef.current?.focus()
    } catch {}
  }
  const controls = ['↑','↓','←','→','ESC','TAB']
  return <div className={'live-terminal-wrap theme-' + themeName}>
    {!hasOutput && <div className="terminal-status-center"><span className={'terminal-status-text ' + connection}>{connection === 'connected' ? 'CONNECTED' : connection === 'connecting' ? 'CONNECTING' : connection === 'disconnected' ? 'CLOSED' : 'CONNECTION ERROR'}</span></div>}
    <div className="xterm-host" ref={hostRef} onClick={() => { terminalRef.current?.focus(); requestAnimationFrame(() => { try { fitRef.current?.fit() } catch {} }) }}/>
    {selectionVisible && <div className="terminal-selection-actions"><button type="button" onPointerDown={e=>e.preventDefault()} onClick={copySelection}><Copy size={14}/> Copy</button><button type="button" onPointerDown={e=>e.preventDefault()} onClick={pasteClipboard}><Download size={14}/> Paste</button></div>}
    <div className="terminal-keybar" onPointerDown={e=>e.preventDefault()}>
      {controls.map(key=><button type="button" key={key} onClick={()=>sendTerminalKey(key)}>{key}</button>)}
      <button type="button" className={ctrlArmed?'armed':''} onClick={()=>{ctrlRef.current=!ctrlRef.current;shiftRef.current=false;setCtrlArmed(ctrlRef.current);setShiftArmed(false)}}>CTRL</button>
      <button type="button" className={shiftArmed?'armed':''} onClick={()=>{shiftRef.current=!shiftRef.current;ctrlRef.current=false;setShiftArmed(shiftRef.current);setCtrlArmed(false)}}>SHIFT</button>
    </div>
  </div>
}

function EditServer({ server, onSave, onClose }) {
  const [form, setForm] = useState({ name: server.name || '', host: server.host || '', port: String(server.port || 22), username: server.username || 'root', secret: '', expiresAt: server.expiresAt ? new Date(server.expiresAt).toISOString().slice(0,10) : '' })
  const [showSecret, setShowSecret] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave({ name: form.name, host: form.host, port: Number(form.port), username: form.username, expiresAt: form.expiresAt || null, ...(form.secret ? { password: form.secret } : {}) })
    } catch (err) {
      setError(err.message || 'Gagal memperbarui konfigurasi.')
    } finally {
      setBusy(false)
    }
  }
  return <div className="terminal-info-backdrop edit-vps-backdrop" role="presentation" onClick={() => { if (!busy) onClose() }}>
    <form className="terminal-info-modal edit-vps-modal" role="dialog" aria-modal="true" aria-labelledby="edit-vps-title" onSubmit={submit} onClick={event => event.stopPropagation()}>
      <div className="terminal-info-heading"><span className="terminal-info-symbol"><Settings size={19}/></span><button type="button" aria-label="Tutup edit konfigurasi" disabled={busy} onClick={onClose}><X size={18}/></button></div>
      <h2 id="edit-vps-title">Edit Configuration</h2>
      <p className="terminal-info-subtitle">Perbarui detail koneksi tanpa menghapus VPS dari workspace.</p>
      <label className="terminal-session-name-field">Nama VPS<input required maxLength={80} value={form.name} onChange={event => update('name', event.target.value)}/></label>
      <label className="terminal-session-name-field">IP address / Host<input required maxLength={253} autoCapitalize="none" value={form.host} onChange={event => update('host', event.target.value)}/></label>
      <div className="edit-vps-field-row">
        <label className="terminal-session-name-field">Port<input required type="number" min="1" max="65535" value={form.port} onChange={event => update('port', event.target.value)}/></label>
        <label className="terminal-session-name-field">SSH username<input required autoCapitalize="none" autoComplete="username" maxLength={80} value={form.username} onChange={event => update('username', event.target.value)}/></label>
      </div>
      <label className="terminal-session-name-field">Tanggal expired <span className="edit-vps-optional">(opsional)</span><input type="date" value={form.expiresAt} onChange={event => update('expiresAt', event.target.value)}/></label>
      <label className="terminal-session-name-field">Password baru <span className="edit-vps-optional">(opsional)</span><span className="edit-vps-password"><input type={showSecret ? 'text' : 'password'} autoComplete="new-password" maxLength={4096} placeholder="Kosongkan jika tidak berubah" value={form.secret} onChange={event => update('secret', event.target.value)}/><button type="button" aria-label={showSecret ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setShowSecret(value => !value)}>{showSecret ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
      <div className="security-note"><LockKeyhole size={15}/><span>Password baru dienkripsi di backend. Password lama tidak ditampilkan.</span></div>
      {error && <div className="auth-error"><AlertCircle size={16}/>{error}</div>}
      <div className="terminal-create-actions"><button className="terminal-info-close" type="button" disabled={busy} onClick={onClose}>Batal</button><button className="terminal-create-submit" type="submit" disabled={busy}>{busy ? <LoaderCircle size={15} className="spin"/> : <Check size={15}/>} {busy ? 'Menyimpan...' : 'Simpan perubahan'}</button></div>
    </form>
  </div>
}


function appServerState(server){if(/failed|offline|disconnected/i.test(server.status||''))return{key:'offline',label:'Offline'};if(!server.lastConnectedAt)return{key:'idle',label:'Idle'};const age=(Date.now()-Date.parse(server.lastConnectedAt))/86400000;if(age>=3)return{key:'unused',label:'Tidak digunakan'};if(age>=1)return{key:'idle',label:'Idle'};return{key:'active',label:'Aktif'}}
function isReleaseNewer(release,currentVersion,currentVersionCode){
  const codeMatch = String(release?.body || '').match(/(?:Version code|versionCode)\s*:\s*(\d+)/i)
  const latestCode = Number(codeMatch?.[1] || 0)
  const installedCode = Number(currentVersionCode || 0)
  if (latestCode > 0 && installedCode > 0) return latestCode > installedCode
  const ver = release?.name?.match(/v?\d+\.\d+\.\d+/i)?.[0]?.replace(/^v/i,'') || release?.tag_name?.match(/v?\d+\.\d+\.\d+/i)?.[0]?.replace(/^v/i,'') || ''
  return Boolean(ver && ver.localeCompare(currentVersion,undefined,{numeric:true}) > 0)
}
function AppInfo({servers,currentVersion,currentVersionCode,release,releaseError,onUpdate}){const groups=[['active','Aktif',Activity],['idle','Idle',Clock3],['unused','Tidak digunakan',CalendarClock],['offline','Offline',Wifi],['total','Total server',Server]];const counts=servers.reduce((a,v)=>{const k=appServerState(v).key;a[k]=(a[k]||0)+1;return a},{total:servers.length});const ver=release?.name?.match(/v?\d+\.\d+\.\d+/i)?.[0]?.replace(/^v/i,'')||'';const newer=isReleaseNewer(release,currentVersion,currentVersionCode);return <section className="app-info-page"><div className="app-info-brand"><img src="/vpsx-icon.svg" alt="VpsX"/><div><strong>VpsX</strong><span>Server workspace</span></div><span className="app-version-pill">v{currentVersion}</span></div><div className="app-info-section"><div className="app-info-section-head"><div><h2>Status server</h2></div><Server size={19}/></div><div className="app-info-counts">{groups.map(([key,label,Icon])=><div className="app-info-count" key={key}><span><Icon size={16}/>{label}</span><strong>{counts[key]||0}</strong></div>)}</div><div className="app-info-server-groups">{groups.slice(0,4).map(([key,label])=>{const matches=servers.filter(v=>appServerState(v).key===key);return <section className="app-info-server-group" key={key}><strong className="app-info-group-title">{label}</strong>{matches.length?matches.map(v=><div className="app-info-server" key={v.id}><div><strong>{v.name}</strong><small>{v.host}</small></div><span className={'app-state '+key}>{label}</span></div>):<p className="app-info-empty">Tidak ada server</p>}</section>})}</div></div><div className="app-info-section"><div className="app-info-section-head"><div><h2>Pembaruan aplikasi</h2></div><PackageCheck size={19}/></div><div className="app-update-meta"><div><span>Versi terpasang</span><strong>v{currentVersion}</strong></div><div><span>Versi terbaru</span><strong>{ver?'v'+ver:'—'}</strong></div><div><span>Status</span><strong className={newer?'update-available':''}>{newer?'Update tersedia':release?'Terbaru':'Memeriksa'}</strong></div></div>{releaseError&&!release&&<small className="app-release-date">{releaseError}</small>}<button className="app-info-action app-update-button" disabled={!newer} onClick={onUpdate}><Download size={17}/>{newer?'Perbarui aplikasi':'Tidak ada pembaruan'}<ChevronRight size={17}/></button></div></section>}
function SecretLibrary({token,onClose}){const[password,setPassword]=useState(''),[items,setItems]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[show,setShow]=useState({});const unlock=async e=>{e.preventDefault();setBusy(true);setError('');try{const d=await apiRequest('/api/secrets/unlock',{token,method:'POST',body:JSON.stringify({password})});setItems(d.secrets||[]);setPassword('')}catch(x){setError(x.message)}finally{setBusy(false)}};return <div className="terminal-info-backdrop secret-library-backdrop" onClick={onClose}><section className="terminal-info-modal secret-library-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><div className="terminal-info-heading"><span className="terminal-info-symbol"><KeyRound size={19}/></span></div><h2>Key</h2><p className="terminal-info-subtitle">Verifikasi password akun untuk membuka kredensial.</p>{!items?<form onSubmit={unlock}><label className="terminal-session-name-field">Password akun<input type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p className="secret-library-error">{error}</p>}<button className="terminal-create-submit" disabled={busy}>{busy?'Memverifikasi...':'Verifikasi & buka'}</button></form>:<div className="secret-library-list">{items.map(v=><div className="secret-library-item" key={v.id}><strong>{v.name}</strong><span>IP / Host: {v.host}:{v.port}</span><span>Username: {v.username}</span><div className="secret-password-row"><code>{show[v.id]?v.password:'••••••••••••'}</code><button onClick={()=>setShow(x=>({...x,[v.id]:!x[v.id]}))}>{show[v.id]?<EyeOff size={16}/>:<Eye size={16}/>}</button><button onClick={()=>navigator.clipboard?.writeText(v.password)}><Copy size={16}/></button></div></div>)}</div>}</section></div>}
const NativeUpdater = registerPlugin('AppUpdater')
function UpdateSheet({release,currentVersion,currentVersionCode,onClose}) {
  const ver=release?.name?.match(/v?\d+\.\d+\.\d+/i)?.[0]?.replace(/^v/i,'')||''
  const newer=isReleaseNewer(release,currentVersion,currentVersionCode)
  const apk=release?.assets?.find(x=>/\.apk$/i.test(x.name)&&/app-release\.apk/i.test(x.name))||release?.assets?.find(x=>/\.apk$/i.test(x.name))
  const [phase,setPhase]=useState('idle')
  const [progress,setProgress]=useState(0)
  const [message,setMessage]=useState('')
  const [downloadId,setDownloadId]=useState(null)
  const started=useRef(false)
  const downloadStartedAt=useRef(0)
  const native=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'
  const startDownload=async()=>{
    if(started.current||!apk?.browser_download_url)return
    started.current=true;downloadStartedAt.current=Date.now();setPhase('downloading');setProgress(0);setMessage('Mengunduh paket pembaruan...')
    try {
      const result=await NativeUpdater.startDownload({url:apk.browser_download_url})
      setDownloadId(result.downloadId)
    } catch(error) {started.current=false;setPhase('error');setMessage(error?.message||'Gagal memulai unduhan.')}
  }
  const beginUpdate=async()=>{
    if(!native){setMessage('Pembaruan langsung hanya tersedia pada APK Android.');return}
    if(!apk){setMessage('File APK rilis belum tersedia.');return}
    try {
      const check=await NativeUpdater.canInstall()
      if(!check.granted){setPhase('permission');setMessage('Izinkan VpsX memasang aplikasi dari sumber ini. Setelah kembali ke VpsX, unduhan akan dimulai otomatis.');await NativeUpdater.requestInstallPermission();return}
      await startDownload()
    } catch(error) {setPhase('error');setMessage(error?.message||'Tidak dapat memeriksa izin instalasi.')}
  }
  useEffect(()=>{
    if(phase!=='permission'||!native)return
    const check=async()=>{try{const r=await NativeUpdater.canInstall();if(r.granted)await startDownload()}catch{}}
    const timer=window.setInterval(check,700)
    const onVisible=()=>{if(document.visibilityState==='visible')check()}
    document.addEventListener('visibilitychange',onVisible)
    return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',onVisible)}
  },[phase,native])
  useEffect(()=>{
    if(phase!=='downloading'||downloadId==null)return
    let live=true
    const poll=async()=>{
      try{
        const r=await NativeUpdater.getDownloadProgress({downloadId})
        if(!live)return
        setProgress(Math.max(0,Math.min(100,Number(r.progress)||0)))
        if(r.status==='complete'){
          setPhase('installing');setMessage('Unduhan selesai. Membuka pemasang Android...')
          await NativeUpdater.installApk({downloadId})
          if(live){setPhase('awaiting');setMessage('Selesaikan konfirmasi pemasangan pada dialog Android.')}
        }else if(r.status==='failed'){started.current=false;setPhase('error');setMessage(r.reason||'Unduhan gagal.')}
        else if(r.status==='pending'){
          if(Date.now()-downloadStartedAt.current>60000){started.current=false;setPhase('error');setMessage('Android belum memulai unduhan setelah 60 detik. Periksa koneksi internet dan Download Manager, lalu coba lagi.')}
          else setMessage('Menyiapkan unduhan...')
        }
      }catch(error){if(live){started.current=false;setPhase('error');setMessage(error?.message||'Gagal memeriksa unduhan.')}}
    }
    const timer=window.setInterval(poll,650);poll()
    return()=>{live=false;window.clearInterval(timer)}
  },[phase,downloadId])
  const busy=['permission','downloading','installing','awaiting'].includes(phase)
  return <div className="update-sheet-backdrop" onClick={busy?undefined:onClose}><section className="update-sheet" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
    <div className="update-sheet-handle"/><div className="update-sheet-head"><span><RefreshCw size={18}/></span><button onClick={onClose} disabled={busy}><X size={19}/></button></div>
    <h2>{newer?'Update VpsX tersedia':'Informasi versi VpsX'}</h2>
    <p>{newer?'Versi baru siap dipasang langsung dari aplikasi.':'Belum ada versi lebih baru yang terdeteksi.'}</p>
    <div className="update-sheet-details"><div><span>Versi saat ini</span><strong>v{currentVersion}</strong></div><div><span>Versi terbaru</span><strong>{ver?'v'+ver:release?.name||'Belum tersedia'}</strong></div><div><span>Status</span><strong>{newer?'Update tersedia':release?'Sudah terbaru':'Belum diketahui'}</strong></div><div><span>Tanggal rilis</span><strong>{release?.published_at?new Date(release.published_at).toLocaleDateString('id-ID'):'—'}</strong></div></div>
    {release?.body&&<div className="update-sheet-notes"><strong>Catatan pembaruan</strong><p>{release.body}</p></div>}
    {busy&&<div className="native-update-progress"><div className="native-update-progress-track"><span style={{width:progress+'%'}}/></div><strong>{phase==='permission'?'Menunggu izin':phase==='downloading'?progress+'%':phase==='installing'?'Menyiapkan installer':'Menunggu konfirmasi Android'}</strong></div>}
    {message&&<p className="update-sheet-status">{message}</p>}
    {newer&&apk?<button className="update-sheet-download" type="button" disabled={busy} onClick={beginUpdate}>{phase==='error'?<RefreshCw size={17}/>:busy?<LoaderCircle size={17} className="spin"/>:<Download size={17}/>} {phase==='error'?'Coba lagi':busy?'Memproses pembaruan':'Perbarui aplikasi'} <ChevronRight size={17}/></button>:<p>File APK belum tersedia pada rilis ini.</p>}
    <small className="update-sheet-note">Android tetap meminta konfirmasi akhir sebelum versi baru dipasang.</small>
  </section></div>
}
export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('vps_placer_session') || '')
  const [user, setUser] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [servers, setServers] = useState([])
  const [active, setActive] = useState('servers')
  const [selected, setSelected] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [fingerprint, setFingerprint] = useState('')
  const [powerNotice, setPowerNotice] = useState(false)
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false)
  const [toolsMenuClosing, setToolsMenuClosing] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [editConfigOpen, setEditConfigOpen] = useState(false)
  const [deleteVerifyName, setDeleteVerifyName] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [terminalSessions, setTerminalSessions] = useState(() => { try { return JSON.parse(localStorage.getItem('vps_placer_terminal_sessions') || '{}') } catch { return {} } })
  const [activeTerminalSession, setActiveTerminalSession] = useState('')
  const [terminalHeaderVisible, setTerminalHeaderVisible] = useState(true)
  const [terminalEdgeSide, setTerminalEdgeSide] = useState('right')
  const [terminalConnection, setTerminalConnection] = useState('connecting')
  const [terminalInfoOpen, setTerminalInfoOpen] = useState(false)
  const [addSessionOpen, setAddSessionOpen] = useState(false)
  const [newSessionName, setNewSessionName] = useState('')
  const [terminalSessionOpen, setTerminalSessionOpen] = useState(false)
  const [terminalHeaderDragX, setTerminalHeaderDragX] = useState(0)
  const [terminalHeaderDragging, setTerminalHeaderDragging] = useState(false)
  const [terminalRevealSide, setTerminalRevealSide] = useState('right')
  const [terminalTheme, setTerminalTheme] = useState(() => localStorage.getItem('vps_placer_terminal_theme') || 'midnight')
  const [terminalFontSize, setTerminalFontSize] = useState(() => Number(localStorage.getItem('vps_placer_terminal_font_size') || 13))
  const [metrics, setMetrics] = useState(null)
  const [metricHistory, setMetricHistory] = useState({ cpu: [], memory: [], disk: [], network: [] })
  const [metricsError, setMetricsError] = useState('')
  const [secretLibraryOpen, setSecretLibraryOpen] = useState(false)
  const [updateSheetOpen, setUpdateSheetOpen] = useState(false)
  const [cloudStudioWorkspace, setCloudStudioWorkspace] = useState(false)
  const [cloudStudioRepoTitle, setCloudStudioRepoTitle] = useState('')
  const [cloudStudioSidebarOpen, setCloudStudioSidebarOpen] = useState(false)
  const [cloudStudioBackSignal, setCloudStudioBackSignal] = useState(0)
  const [cloudStudioTerminalOpen, setCloudStudioTerminalOpen] = useState(false)
  const [cloudStudioTerminalSessionId, setCloudStudioTerminalSessionId] = useState('')
  const [cloudStudioPoweringOff, setCloudStudioPoweringOff] = useState(false)
  const [cloudStudioPowerConfirmOpen, setCloudStudioPowerConfirmOpen] = useState(false)
  const [cloudStudioPowerError, setCloudStudioPowerError] = useState('')
  const [release, setRelease] = useState(null)
  const [releaseError, setReleaseError] = useState('')
  const [nativeVersionCode, setNativeVersionCode] = useState(0)
  const [nativeVersionName, setNativeVersionName] = useState('')
  const currentAppVersion = nativeVersionName || APP_VERSION
  const terminalDragStart = useRef(null)
  const menuTimer = useRef(null)
  const previousPage = useRef('overview')
  const current = servers.find(server => server.id === selected) || servers[0]

  useEffect(() => {
    if (!token || !current || !current.hostKeyTrusted || !['overview', 'monitoring'].includes(active)) {
      setMetrics(null)
      return
    }
    let live = true
    const loadMetrics = async () => {
      try {
        const result = await apiRequest('/api/servers/' + current.id + '/metrics', { token })
        if (!live) return
        setMetrics(result.metrics)
        setMetricsError('')
        setMetricHistory(history => ({
          cpu: [...history.cpu, result.metrics.cpu].slice(-36),
          memory: [...history.memory, result.metrics.memoryPercent].slice(-36),
          disk: [...history.disk, result.metrics.diskPercent].slice(-36),
          network: [...history.network, result.metrics.networkRxMbps + result.metrics.networkTxMbps].slice(-36)
        }))
      } catch (error) {
        if (live) setMetricsError(error.message || 'Data resource tidak tersedia')
      }
    }
    loadMetrics()
    const timer = window.setInterval(loadMetrics, 6000)
    return () => { live = false; window.clearInterval(timer) }
  }, [token, current?.id, current?.hostKeyTrusted, active])

  const navigateTo = target => {
    if (target !== active) previousPage.current = active
    if (menuTimer.current) window.clearTimeout(menuTimer.current)
    if (toolsMenuOpen) {
      setToolsMenuClosing(true)
      menuTimer.current = window.setTimeout(() => {
        setToolsMenuOpen(false)
        setToolsMenuClosing(false)
        setActive(target)
        menuTimer.current = null
      }, 260)
      return
    }
    setActive(target)
  }

  const goBackFromMonitoring = () => navigateTo(previousPage.current || 'overview')
  const sessionsForServer = current ? (terminalSessions[current.id] || []) : []
  const createTerminalSession = () => {
    if (!current) { setNotice('Pilih server VPS terlebih dahulu.'); return }
    const name = newSessionName.trim()
    if (!name) return
    const session = { id: 'session-' + Date.now(), name, status: 'Session kosong', command: '', createdAt: Date.now() }
    setTerminalSessions(all => {
      const updated = { ...all, [current.id]: [...(all[current.id] || []), session] }
      localStorage.setItem('vps_placer_terminal_sessions', JSON.stringify(updated))
      return updated
    })
    setNewSessionName('')
    setAddSessionOpen(false)
  }
  const openCreateSession = () => { setNewSessionName(''); setAddSessionOpen(true) }
  const removeTerminalSession = () => {
    if (!current || !selectedTerminalSession) return
    setTerminalSessions(all => {
      const updated = { ...all, [current.id]: (all[current.id] || []).filter(session => session.id !== selectedTerminalSession.id) }
      localStorage.setItem('vps_placer_terminal_sessions', JSON.stringify(updated))
      return updated
    })
    setTerminalInfoOpen(false)
    setTerminalSessionOpen(false)
    setActiveTerminalSession('')
    setTerminalHeaderVisible(true)
    setTerminalConnection('disconnected')
  }
  const openTerminalSession = id => { setActiveTerminalSession(id); setTerminalSessionOpen(true); setTerminalHeaderVisible(true); setTerminalInfoOpen(false) }
  const hideTerminalHeader = side => { setTerminalEdgeSide(side); setTerminalRevealSide(side); setTerminalHeaderDragX(0); setTerminalHeaderDragging(false); setTerminalHeaderVisible(false) }
  const dragTerminalHeader = (phase, delta) => { if (phase === 'start') setTerminalHeaderDragging(true); else if (phase === 'move') setTerminalHeaderDragX(Math.max(-window.innerWidth, Math.min(window.innerWidth, delta))); else { setTerminalHeaderDragging(false); setTerminalHeaderDragX(0); if (Math.abs(delta) > 58) hideTerminalHeader(delta < 0 ? 'left' : 'right') } }
  const changeTerminalTheme = value => { setTerminalTheme(value); localStorage.setItem('vps_placer_terminal_theme', value) }
  const changeTerminalFont = delta => setTerminalFontSize(value => { const next = Math.max(10, Math.min(22, value + delta)); localStorage.setItem('vps_placer_terminal_font_size', String(next)); return next })
  const closeTerminalSession = () => { setTerminalSessionOpen(false); setTerminalHeaderVisible(true); setTerminalInfoOpen(false) }
  const powerOffTerminalSession = async () => {
    if (!current || !selectedTerminalSession) return
    try {
      await apiRequest('/api/terminal/poweroff', { token, method: 'POST', body: JSON.stringify({ serverId: current.id, sessionId: selectedTerminalSession.id }) })
      setTerminalSessions(all => {
        const updated = { ...all, [current.id]: (all[current.id] || []).filter(session => session.id !== selectedTerminalSession.id) }
        localStorage.setItem('vps_placer_terminal_sessions', JSON.stringify(updated))
        return updated
      })
      setTerminalSessionOpen(false)
      setActiveTerminalSession('')
      setTerminalHeaderVisible(true)
      setTerminalInfoOpen(false)
      setTerminalConnection('disconnected')
      setNotice('Session berhasil dimatikan.')
    } catch (error) {
      setNotice(error.message || 'Session gagal dimatikan. Session tetap berjalan.')
    }
  }
  const revealTerminalHeader = () => { setTerminalHeaderVisible(true); setTerminalHeaderDragging(false); setTerminalHeaderDragX(0) }

  const toggleToolsMenu = () => {
    if (menuTimer.current) window.clearTimeout(menuTimer.current)
    setToolsMenuClosing(false)
    setToolsMenuOpen(value => !value)
  }

  const signOut = async () => {
    try { if (token) await apiRequest('/api/auth/logout', { token, method: 'POST' }) } catch {}
    localStorage.removeItem('vps_placer_session')
    setToken('')
    setUser(null)
    setServers([])
    setSelected('')
    setActive('servers')
  }

  const loadWorkspace = async sessionToken => {
    const [me, list] = await Promise.all([
      apiRequest('/api/auth/me', { token: sessionToken }),
      apiRequest('/api/servers', { token: sessionToken })
    ])
    setUser(me.user)
    setServers(list.servers || [])
    setSelected(current => list.servers.some(server => server.id === current) ? current : (list.servers[0]?.id || ''))
  }

  useEffect(() => {
    let live = true
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      NativeUpdater.getAppVersion().then(info => {
        if (!live) return
        setNativeVersionCode(Number(info.versionCode) || 0)
        setNativeVersionName(String(info.versionName || ''))
      }).catch(error => console.warn('Tidak dapat membaca versi Android:', error))
    }
    return () => { live = false }
  }, [])

  useEffect(() => {
    let live = true
    const checkLatestRelease = async () => {
      try {
        const response = await fetch(API_URL + '/api/releases/latest?check=' + Date.now(), {
          headers: { Accept: 'application/json' },
          cache: 'no-store'
        })
        if (!response.ok) throw new Error('Informasi rilis belum tersedia (' + response.status + ').')
        const latest = await response.json()
        if (live) { setRelease(latest); setReleaseError('') }
      } catch (error) {
        if (live) setReleaseError(error.message || 'Gagal memeriksa pembaruan.')
      }
    }
    checkLatestRelease()
    const releaseTimer = window.setInterval(checkLatestRelease, 30000)
    const onVisible = () => { if (document.visibilityState === 'visible') checkLatestRelease() }
    document.addEventListener('visibilitychange', onVisible)
    if (!token) {
      setAuthChecked(true)
    } else {
      Promise.all([
        apiRequest('/api/auth/me', { token }),
        apiRequest('/api/servers', { token })
      ]).then(([me, list]) => {
        if (!live) return
        setUser(me.user)
        setServers(list.servers || [])
        setSelected(list.servers?.[0]?.id || '')
      }).catch(() => {
        localStorage.removeItem('vps_placer_session')
        if (live) { setToken(''); setUser(null) }
      }).finally(() => { if (live) setAuthChecked(true) })
    }
    return () => {
      live = false
      window.clearInterval(releaseTimer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const onAuthenticated = async data => {
    localStorage.setItem('vps_placer_session', data.token)
    setToken(data.token)
    setUser(data.user)
    const list = await apiRequest('/api/servers', { token: data.token })
    setServers(list.servers || [])
    setSelected(list.servers?.[0]?.id || '')
    setAuthChecked(true)
  }

  const addServer = async server => {
    const data = await apiRequest('/api/servers', { token, method: 'POST', body: JSON.stringify(server) })
    setServers(list => [...list, data.server])
    setSelected(data.server.id)
    navigateTo('overview')
    setNotice('Server berhasil disimpan. Jalankan tes koneksi untuk memverifikasi SSH.')
  }

  const updateCurrentServer = async changes => {
    if (!current) return
    const data = await apiRequest('/api/servers/' + current.id, { token, method: 'PATCH', body: JSON.stringify(changes) })
    setServers(list => list.map(server => server.id === current.id ? data.server : server))
    setEditConfigOpen(false)
    setNotice('Konfigurasi VPS berhasil diperbarui.')
  }

  const openEditConfiguration = () => {
    if (!current) { setNotice('Pilih VPS terlebih dahulu.'); return }
    setEditConfigOpen(true)
  }

  const deleteCurrentServer = async () => {
    if (!current || deleteVerifyName.trim() !== current.name || deleteBusy) return
    setDeleteBusy(true)
    setDeleteError('')
    try {
      const deletedId = current.id
      await apiRequest('/api/servers/' + deletedId, { token, method: 'DELETE' })
      const remaining = servers.filter(server => server.id !== deletedId)
      setServers(remaining)
      setSelected(remaining[0]?.id || '')
      setTerminalSessions(all => {
        const updated = { ...all }
        delete updated[deletedId]
        localStorage.setItem('vps_placer_terminal_sessions', JSON.stringify(updated))
        return updated
      })
      setDeleteConfirmOpen(false)
      setDeleteVerifyName('')
      setActive('servers')
      setNotice('VPS berhasil dihapus dari workspace.')
    } catch (error) {
      setDeleteError(error.message || 'Gagal menghapus VPS. Coba lagi.')
    } finally { setDeleteBusy(false) }
  }

  const openDeleteConfirmation = () => {
    if (!current) { setNotice('Pilih VPS terlebih dahulu.'); return }
    setDeleteVerifyName('')
    setDeleteError('')
    setDeleteConfirmOpen(true)
  }

  const testConnection = async () => {
    if (!current) return
    setBusy(true)
    setNotice('')
    setFingerprint('')
    try {
      const result = await apiRequest('/api/servers/' + current.id + '/test', { token, method: 'POST', body: '{}' })
      if (result.trusted) {
        setServers(list => list.map(item => item.id === current.id ? result.server : item))
        setNotice('Koneksi SSH berhasil dan host key sudah terverifikasi.')
      } else {
        setFingerprint(result.fingerprint)
        setNotice('Server merespons. Cocokkan fingerprint dengan penyedia VPS sebelum menyetujuinya.')
      }
    } catch (error) {
      setNotice(error.message)
      setServers(list => list.map(item => item.id === current.id ? { ...item, status: 'Connection failed' } : item))
    } finally { setBusy(false) }
  }

  const trustHost = async () => {
    if (!current || !fingerprint) return
    setBusy(true)
    try {
      await apiRequest('/api/servers/' + current.id + '/trust', { token, method: 'POST', body: JSON.stringify({ fingerprint }) })
      setFingerprint('')
      setNotice('Fingerprint disimpan. Jalankan tes koneksi sekali lagi untuk membuka sesi SSH.')
      setServers(list => list.map(item => item.id === current.id ? { ...item, hostKeyTrusted: true, hostKeyPending: false, status: 'Host verified' } : item))
    } catch (error) { setNotice(error.message) } finally { setBusy(false) }
  }

  const filtered = useMemo(() => servers.filter(server => server.name.toLowerCase().includes(search.toLowerCase()) || server.host.toLowerCase().includes(search.toLowerCase())), [servers, search])
  const headerMeta = {
    servers: { title: 'Server' }, add: { title: 'Add VPS' }, overview: { title: 'Info VPS' }, appInfo: { title: 'Info App' },
    terminal: { title: 'Terminal' }, files: { title: 'File Manager' }, monitoring: { title: 'Monitoring' }, cloudStudio: { title: cloudStudioWorkspace ? cloudStudioRepoTitle || 'Repository' : 'Cloud Studio' }, 
    notifications: { title: 'Notifications' }, settings: { title: 'Settings' }, help: { title: 'Quick Start' }
  }
  const currentHeader = headerMeta[active] || headerMeta.servers
  const selectedTerminalSession = sessionsForServer.find(session => session.id === activeTerminalSession)

  if (!authChecked) return <div className="auth-loading"><LoaderCircle className="spin" size={25}/> Menghubungkan workspace...</div>
  if (!token || !user) return <AuthScreen onAuthenticated={onAuthenticated}/>

  return <div className="app-shell">
    <main className="main-area">
      {(active !== 'terminal' || !selectedTerminalSession || terminalHeaderVisible) && <PageHeader title={active === 'terminal' && terminalSessionOpen && selectedTerminalSession ? selectedTerminalSession.name : currentHeader.title} icon={Server} active={active === 'terminal' && !terminalSessionOpen ? 'terminal-list' : active} search={search} onSearchChange={setSearch} toolsMenuOpen={toolsMenuOpen} toolsMenuClosing={toolsMenuClosing} onToggleTools={toggleToolsMenu} onNavigateTool={navigateTo} onDeleteServer={openDeleteConfirmation} onEditServer={openEditConfiguration} onBack={active === 'terminal' ? (terminalSessionOpen ? closeTerminalSession : goBackFromMonitoring) : goBackFromMonitoring} onInfo={() => setTerminalInfoOpen(true)} onSecrets={() => setSecretLibraryOpen(true)} onSignOut={signOut} onCloudConnect={() => window.open('https://github.com/apps/vpsx-cloud-studio/installations/new', '_blank', 'noopener,noreferrer')} cloudStudioWorkspace={cloudStudioWorkspace} cloudStudioSidebarOpen={cloudStudioSidebarOpen} cloudStudioTerminalOpen={cloudStudioTerminalOpen} cloudStudioPoweringOff={cloudStudioPoweringOff} onCloudPowerOff={() => {setCloudStudioPowerError('');setCloudStudioPowerConfirmOpen(true)}} onCloudBack={() => {setCloudStudioBackSignal(value => value + 1);setCloudStudioWorkspace(false);setCloudStudioSidebarOpen(false)}} onCloudToggleSidebar={() => setCloudStudioSidebarOpen(value => !value)} onTerminalSwipe={hideTerminalHeader} onTerminalDrag={dragTerminalHeader} terminalDragX={terminalHeaderDragX} terminalDragging={terminalHeaderDragging} terminalRevealSide={terminalRevealSide} terminalReveal={active === 'terminal' && !!selectedTerminalSession && terminalSessionOpen && terminalHeaderVisible}/>}
      <div className={active === 'cloudStudio' && cloudStudioWorkspace ? "page-content page-transition cloud-studio-page" : "page-content page-transition"} key={active}>
        {active === 'overview' && <>
          {current ? <>
            <div className="server-info-summary">
              <div><span>Status koneksi</span><strong className={`status-pill ${/connected|online|aktif|berhasil/i.test(current.status || '') ? 'connected' : 'disconnected'}`}><i/>{current.status}</strong></div>
              <div><span>SSH username</span><strong>{current.username || 'root'}</strong></div>
              <div><span>Alamat server</span><strong>{current.host}:{current.port || '22'}</strong></div>
              <div><span>Host key</span><strong><span className={current.hostKeyTrusted ? 'verification-mark verified' : 'verification-mark unverified'}>{current.hostKeyTrusted ? 'Terverifikasi' : current.hostKeyPending ? 'Menunggu persetujuan' : 'Belum diverifikasi'}</span></strong></div>
            </div>
            <div className="section-head"><div><h2>Resource server</h2><p>{metrics ? 'Live · diperbarui otomatis setiap 6 detik' : current.hostKeyTrusted ? (metricsError || 'Mengambil data resource VPS...') : 'Verifikasi host key untuk mulai membaca resource.'}</p></div></div>
            <div className="stats-grid">
              <MetricCard icon={Cpu} label="CPU usage" value={metrics ? metrics.cpu.toFixed(1) : '—'} unit="%" sub={metrics ? 'Penggunaan prosesor' : 'Menunggu data'} points={metricHistory.cpu}/>
              <MetricCard icon={Database} label="Memory" value={metrics ? metrics.memoryPercent.toFixed(1) : '—'} unit="%" sub={metrics ? metrics.memoryUsedMb.toFixed(0) + ' / ' + metrics.memoryTotalMb.toFixed(0) + ' MB' : 'Menunggu data'} points={metricHistory.memory}/>
              <MetricCard icon={HardDrive} label="Storage" value={metrics ? metrics.diskPercent.toFixed(1) : '—'} unit="%" sub={metrics ? metrics.diskUsedMb.toFixed(0) + ' / ' + metrics.diskTotalMb.toFixed(0) + ' MB' : 'Menunggu data'} points={metricHistory.disk}/>
              <MetricCard icon={Wifi} label="Network" value={metrics ? metrics.networkRxMbps.toFixed(2) : '—'} unit=" Mbps" sub={metrics ? 'RX · TX ' + metrics.networkTxMbps.toFixed(2) + ' Mbps' : 'Menunggu data'} points={metricHistory.network}/>
            </div>
            <div className="ssh-test-action"><button className="btn primary" disabled={busy} onClick={testConnection}>{busy ? <LoaderCircle size={17} className="spin"/> : <Wifi size={17}/>} Tes koneksi SSH</button></div>
          </> : <Empty onAdd={() => setActive('add')}/>}
        </>}
        {active === 'add' && <AddServer onAdd={addServer}/>}
        {active === 'cloudStudio' && <CloudStudio token={token} terminalServerId={current?.id} sidebarOpen={cloudStudioSidebarOpen} backSignal={cloudStudioBackSignal} powerOffSignal={cloudStudioPowerOffSignal} onTerminalStateChange={(open, sessionId = '') => {setCloudStudioTerminalOpen(open);setCloudStudioTerminalSessionId(sessionId)}} onSidebarOpenChange={setCloudStudioSidebarOpen} onWorkspaceChange={(open, name = '') => {setCloudStudioWorkspace(open);setCloudStudioRepoTitle(name)}} onBackToRepos={() => {setCloudStudioWorkspace(false);setCloudStudioSidebarOpen(false)}}/>}
        {active === 'appInfo' && <AppInfo servers={servers} currentVersion={currentAppVersion} currentVersionCode={nativeVersionCode} release={release} releaseError={releaseError} onUpdate={() => setUpdateSheetOpen(true)}/>}
        {active === 'servers' && <>
          <div className="server-list-layout"><aside className="server-list-sidebar"><div className="server-list-label">SERVER LIST</div>{filtered.map(server => <button key={server.id} className={selected === server.id ? 'server-list-item selected' : 'server-list-item'} onClick={() => {setSelected(server.id);setActive('overview')}}><span className="server-card-icon"><Server size={19}/></span><span className="server-list-copy"><strong>{server.name}</strong><small>{server.host}</small><small className="server-list-status">{server.status}</small></span><ChevronRight size={17}/></button>)}{!filtered.length && <div className="server-list-empty">{search ? 'Server tidak ditemukan.' : 'Belum ada server. Tekan + untuk menambahkan VPS.'}</div>}</aside><section className="server-list-placeholder"><Server size={27}/><strong>Pilih server VPS</strong><span>Pilih salah satu server di sebelah kiri untuk membuka Info VPS.</span></section></div>
        </>}
        {active === 'terminal' && <section className={selectedTerminalSession && terminalSessionOpen ? 'terminal-workspace is-session-open' : 'terminal-workspace'}>
          {(!selectedTerminalSession || !terminalSessionOpen) ? <>
            <div className="terminal-list-heading"><div><p>{current?.name || 'Pilih VPS'} · {sessionsForServer.length} sesi</p></div></div>
            {current ? <div className="terminal-session-list">{sessionsForServer.length ? sessionsForServer.map(session => <button className="terminal-session-item" key={session.id} onClick={() => openTerminalSession(session.id)}><span className="terminal-session-icon"><Terminal size={19}/></span><span className="terminal-session-copy"><strong>{session.name}</strong><small>{session.status}{session.command ? ' · ' + session.command : ''}</small></span><ChevronRight size={18}/></button>) : <div className="terminal-session-empty"><Terminal size={25}/><strong>Belum ada sesi terminal</strong><span>Tekan + untuk membuat sesi baru.</span></div>}</div> : <div className="terminal-session-empty"><Server size={25}/><strong>Belum ada VPS dipilih</strong><button className="btn secondary" onClick={() => navigateTo('servers')}>Pilih server</button></div>}
            {current && <button className="terminal-create-session" aria-label="Buat sesi terminal" onClick={openCreateSession}><Plus size={25}/></button>}
          </> : <div className="terminal-session-view" style={!terminalSessionOpen ? {position:'fixed',left:'-200vw',top:0,width:'100vw',height:'100dvh',visibility:'hidden',pointerEvents:'none'} : {}}><LiveTerminal token={token} serverId={current?.id} sessionId={selectedTerminalSession.id} themeName={terminalTheme} fontSize={terminalFontSize} onThemeChange={changeTerminalTheme} onFontChange={changeTerminalFont} onConnectionChange={setTerminalConnection}/></div>}
          {selectedTerminalSession && terminalSessionOpen && !terminalHeaderVisible && <div className={'terminal-edge-handle side-' + terminalEdgeSide} role="button" tabIndex={0} aria-label="Tampilkan header" onClick={revealTerminalHeader} onTouchStart={event => {terminalDragStart.current = event.touches[0].clientX}} onTouchEnd={event => {const delta = event.changedTouches[0].clientX - (terminalDragStart.current ?? event.changedTouches[0].clientX); if ((terminalEdgeSide === 'right' && delta < -24) || (terminalEdgeSide === 'left' && delta > 24)) revealTerminalHeader(); terminalDragStart.current = null}} onKeyDown={event => {if(event.key === 'Enter' || event.key === ' ') revealTerminalHeader()}}><span/></div>}
        </section>}
        {active === 'files' && <ToolPlaceholder icon={Folder} title="File manager" text="Browse, upload, download, and organize files on your VPS." detail="Remote file access belum tersedia karena sesi SSH interaktif belum dibuat."/>}
        {active === 'monitoring' && <section className="monitoring-page">
          <div className="monitoring-server"><div><strong>{current?.name || 'VPS'}</strong><small>{metrics ? 'LIVE RESOURCE MONITOR' : current?.hostKeyTrusted ? (metricsError || 'Menghubungkan ke VPS...') : 'Host key belum diverifikasi'}</small></div><i className={metrics ? 'monitoring-status online' : 'monitoring-status'}/></div>
          {current ? <div className="monitoring-chart-grid">
            <MetricCard icon={Cpu} label="CPU usage" value={metrics ? metrics.cpu.toFixed(1) : '—'} unit="%" sub="Real-time processor load" points={metricHistory.cpu}/>
            <MetricCard icon={Database} label="Memory" value={metrics ? metrics.memoryPercent.toFixed(1) : '—'} unit="%" sub={metrics ? metrics.memoryUsedMb.toFixed(0) + ' / ' + metrics.memoryTotalMb.toFixed(0) + ' MB used' : 'RAM utilization'} points={metricHistory.memory}/>
            <MetricCard icon={HardDrive} label="Storage" value={metrics ? metrics.diskPercent.toFixed(1) : '—'} unit="%" sub={metrics ? metrics.diskUsedMb.toFixed(0) + ' / ' + metrics.diskTotalMb.toFixed(0) + ' MB used' : 'Root filesystem'} points={metricHistory.disk}/>
            <MetricCard icon={Wifi} label="Network RX" value={metrics ? metrics.networkRxMbps.toFixed(2) : '—'} unit=" Mbps" sub={metrics ? 'TX ' + metrics.networkTxMbps.toFixed(2) + ' Mbps' : 'Inbound / outbound traffic'} points={metricHistory.network}/>
          </div> : <div className="monitoring-empty"><Activity size={22}/><span>Pilih VPS untuk melihat monitoring.</span></div>}
          <div className="monitoring-footnote">Grafik diperbarui setiap 6 detik. Aktivitas tetap terbaca meskipun VPS sedang idle.</div>
        </section>}
        {active === 'notifications' && <ToolPlaceholder icon={Bell} title="Notifications" text="Important server events, connection changes, and alerts." detail="You are all caught up. No notifications yet."/>}
        {active === 'settings' && <div className="tool-placeholder"><div className="tool-icon"><Settings size={25}/></div><p>{user.email}</p><button className="btn secondary" onClick={signOut}><LogOut size={16}/> Keluar dari workspace</button></div>}
        {active === 'help' && <ToolPlaceholder icon={CircleHelp} title="Quick start" text="Your VPS management workspace." detail="Tambahkan VPS melalui tombol +. Verifikasi fingerprint host sebelum memakai koneksi SSH."/>}
      </div>
    </main>
    {active !== 'monitoring' && active !== 'terminal' && !(active === 'cloudStudio' && cloudStudioWorkspace) && <nav className="bottom-bubble-nav" aria-label="Navigasi utama">
      <button aria-label="VPS" title="VPS" className={active === 'servers' ? 'bubble-nav-item active' : 'bubble-nav-item'} onClick={() => navigateTo('servers')}><Server size={21} strokeWidth={2.1}/></button>
      <button aria-label="Tambah server" title="Tambah server" className={active === 'add' ? 'bubble-nav-item bubble-add-item active' : 'bubble-nav-item bubble-add-item'} onClick={() => navigateTo('add')}><Plus size={23} strokeWidth={2.1}/></button>
      <button aria-label="Info VPS" title="Info VPS" className={active === 'overview' ? 'bubble-nav-item active' : 'bubble-nav-item'} onClick={() => navigateTo('overview')}><Activity size={21} strokeWidth={2.1}/></button>
      <button aria-label="Info App" title="Info App" className={active === 'appInfo' ? 'bubble-nav-item active' : 'bubble-nav-item'} onClick={() => navigateTo('appInfo')}><Info size={21} strokeWidth={2.1}/></button>
      <button aria-label="Cloud Studio" title="Cloud Studio" className={active === 'cloudStudio' ? 'bubble-nav-item active' : 'bubble-nav-item'} onClick={() => navigateTo('cloudStudio')}><Code2 size={21} strokeWidth={2.1}/></button>
    </nav>}
    {active === 'terminal' && selectedTerminalSession && terminalInfoOpen && <div className="terminal-info-backdrop" role="presentation" onClick={() => setTerminalInfoOpen(false)}><section className="terminal-info-modal" role="dialog" aria-modal="true" aria-labelledby="terminal-info-title" onClick={event => event.stopPropagation()}>
      <div className="terminal-info-heading"><span className="terminal-info-symbol"><Info size={19}/></span><button type="button" aria-label="Tutup info sesi" onClick={() => setTerminalInfoOpen(false)}><X size={18}/></button></div>
      <h2 id="terminal-info-title">Info session</h2><p className="terminal-info-subtitle">Detail sesi terminal dan koneksi SSH saat ini.</p>
      <div className="terminal-info-status"><i className={terminalConnection}/><span>{terminalConnection === 'connected' ? 'SSH Connected' : terminalConnection === 'connecting' ? 'Menghubungkan...' : terminalConnection === 'disconnected' ? 'Terputus' : 'Connection error'}</span></div>
      <div className="terminal-info-rows"><div><span>Nama sesi</span><strong>{selectedTerminalSession.name}</strong></div><div><span>Server</span><strong>{current?.name || 'VPS'}</strong></div><div><span>Alamat</span><strong>{current ? current.host + ':' + (current.port || 22) : '—'}</strong></div><div><span>SSH username</span><strong>{current?.username || 'root'}</strong></div><div><span>Host key</span><strong>{current?.hostKeyTrusted ? 'Terverifikasi' : 'Belum diverifikasi'}</strong></div><div><span>Dibuat</span><strong>{selectedTerminalSession.createdAt ? new Date(selectedTerminalSession.createdAt).toLocaleString('id-ID') : '—'}</strong></div></div>
      <button className="terminal-info-close" type="button" onClick={() => setTerminalInfoOpen(false)}>Tutup</button><button className="terminal-remove-session" type="button" onClick={removeTerminalSession}><Trash2 size={15}/> Remove session</button><button className="terminal-poweroff-button" type="button" onClick={powerOffTerminalSession}>Power off session</button></section></div>}
    {addSessionOpen && <div className="terminal-info-backdrop" role="presentation" onClick={() => setAddSessionOpen(false)}><form className="terminal-info-modal terminal-create-modal" role="dialog" aria-modal="true" aria-labelledby="terminal-create-title" onSubmit={event => {event.preventDefault();createTerminalSession()}} onClick={event => event.stopPropagation()}><div className="terminal-info-heading"><span className="terminal-info-symbol"><Terminal size={19}/></span><button type="button" aria-label="Tutup" onClick={() => setAddSessionOpen(false)}><X size={18}/></button></div><h2 id="terminal-create-title">Buat session</h2><p className="terminal-info-subtitle">Masukkan nama untuk pekerjaan yang akan dijalankan.</p><label className="terminal-session-name-field">Nama session<input autoFocus required maxLength={60} placeholder="Contoh: Setup server" value={newSessionName} onChange={event => setNewSessionName(event.target.value)}/></label><div className="terminal-create-actions"><button className="terminal-info-close" type="button" onClick={() => setAddSessionOpen(false)}>Batal</button><button className="terminal-create-submit" type="submit"><Plus size={15}/> Buat session</button></div></form></div>}
    {cloudStudioPowerConfirmOpen && <div className="terminal-info-backdrop cloud-power-backdrop" role="presentation" onClick={() => {if (!cloudStudioPoweringOff) setCloudStudioPowerConfirmOpen(false)}}><section className="terminal-info-modal cloud-power-modal" role="dialog" aria-modal="true" aria-labelledby="cloud-power-title" onClick={event => event.stopPropagation()}><div className="terminal-info-heading"><span className="cloud-power-symbol"><Power size={20}/></span><button type="button" aria-label="Tutup konfirmasi" disabled={cloudStudioPoweringOff} onClick={() => setCloudStudioPowerConfirmOpen(false)}><X size={18}/></button></div><h2 id="cloud-power-title">Matikan proses terminal?</h2><p className="terminal-info-subtitle">Proses yang berjalan di sesi terminal ini akan dihentikan. Terminal tetap terbuka dan file repository tidak akan dihapus.</p>{cloudStudioPowerError && <p className="cloud-power-error">{cloudStudioPowerError}</p>}<div className="terminal-create-actions"><button className="terminal-info-close" type="button" disabled={cloudStudioPoweringOff} onClick={() => setCloudStudioPowerConfirmOpen(false)}>Batal</button><button className="cloud-power-confirm" type="button" disabled={cloudStudioPoweringOff} onClick={async () => {if (!current?.id || !cloudStudioTerminalSessionId) return;setCloudStudioPoweringOff(true);setCloudStudioPowerError('');try {await apiRequest('/api/terminal/poweroff', {token,method:'POST',body:JSON.stringify({serverId:current.id,sessionId:cloudStudioTerminalSessionId})});setCloudStudioPowerConfirmOpen(false)} catch(error) {setCloudStudioPowerError(error.message || 'Gagal mematikan proses terminal.')} finally {setCloudStudioPoweringOff(false)}}}>{cloudStudioPoweringOff ? <LoaderCircle size={15} className="spin"/> : <Power size={15}/>} {cloudStudioPoweringOff ? 'Mematikan...' : 'Matikan proses'}</button></div></section></div>}
    {editConfigOpen && current && <EditServer key={current.id} server={current} onSave={updateCurrentServer} onClose={() => setEditConfigOpen(false)}/>}
    {deleteConfirmOpen && current && <div className="terminal-info-backdrop delete-vps-backdrop" role="presentation" onClick={() => {if (!deleteBusy) setDeleteConfirmOpen(false)}}><form className="terminal-info-modal delete-vps-modal" role="dialog" aria-modal="true" aria-labelledby="delete-vps-title" onSubmit={event => {event.preventDefault();deleteCurrentServer()}} onClick={event => event.stopPropagation()}><div className="terminal-info-heading"><span className="delete-vps-symbol"><Trash2 size={20}/></span><button type="button" aria-label="Tutup konfirmasi" disabled={deleteBusy} onClick={() => setDeleteConfirmOpen(false)}><X size={18}/></button></div><h2 id="delete-vps-title">Hapus VPS?</h2><p className="terminal-info-subtitle">VPS <strong>{current.name}</strong> akan dihapus dari workspace VpsX, termasuk data koneksi yang tersimpan. Server fisik di provider tidak akan dimatikan atau dihancurkan.</p><div className="delete-vps-warning"><AlertCircle size={16}/><span>Tindakan ini tidak dapat dibatalkan dari VpsX.</span></div><label className="terminal-session-name-field">Ketik <strong>{current.name}</strong> untuk verifikasi<input autoFocus autoComplete="off" spellCheck="false" maxLength="80" placeholder="Nama VPS" value={deleteVerifyName} onChange={event => setDeleteVerifyName(event.target.value)}/></label>{deleteError && <p className="delete-vps-error">{deleteError}</p>}<div className="terminal-create-actions"><button className="terminal-info-close" type="button" disabled={deleteBusy} onClick={() => setDeleteConfirmOpen(false)}>Batal</button><button className="delete-vps-submit" type="submit" disabled={deleteBusy || deleteVerifyName.trim() !== current.name}>{deleteBusy ? <LoaderCircle size={15} className="spin"/> : <Trash2 size={15}/>} {deleteBusy ? 'Menghapus...' : 'Hapus VPS'}</button></div></form></div>}
    {secretLibraryOpen && <SecretLibrary token={token} onClose={() => setSecretLibraryOpen(false)}/>}
    {updateSheetOpen && <UpdateSheet release={release} currentVersion={currentAppVersion} currentVersionCode={nativeVersionCode} onClose={() => setUpdateSheetOpen(false)}/>}
    {notice && <div className="alert-backdrop" role="presentation" onClick={() => {setNotice('');setFingerprint('')}}><section className="alert-card" role="dialog" aria-modal="true" onClick={event => event.stopPropagation()}><div className={fingerprint ? 'alert-symbol warning' : /berhasil|disimpan|terverifikasi/i.test(notice) ? 'alert-symbol success' : 'alert-symbol error'}>{fingerprint ? <ShieldCheck size={25}/> : /berhasil|disimpan|terverifikasi/i.test(notice) ? <Check size={25}/> : <AlertCircle size={25}/>}</div><p>{notice}</p>{fingerprint && <div className="alert-fingerprint"><code>{fingerprint}</code><small>Cocokkan fingerprint ini dengan informasi dari penyedia VPS sebelum menyetujui.</small><button className="btn primary" disabled={busy} onClick={trustHost}><Check size={15}/> Verifikasi host key</button></div>}</section></div>}
  </div>
}

function Empty({ onAdd }) { return <div className="empty-state"><div className="empty-icon"><Cloud size={22}/></div><strong>Belum ada VPS</strong><span>Gunakan tombol + di navigasi bawah untuk menambahkan server.</span></div> }
function ToolPlaceholder({ icon: Icon, title, text, detail }) { return <div className="tool-placeholder"><div className="tool-icon"><Icon size={25}/></div><p>{text}</p><div className="placeholder-note"><ShieldCheck size={18}/><span>{detail}</span></div></div> }
