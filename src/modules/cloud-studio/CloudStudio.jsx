import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Github, Folder, FolderOpen, FileCode2, Search, GitBranch, ChevronRight, LoaderCircle, RefreshCw, Terminal as TerminalIcon, CircleDot, Save, Check } from 'lucide-react'
import { Terminal as XTerminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

async function request(path, token, options = {}) {
  const response = await fetch(API_URL + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...(options.headers || {}) }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Permintaan GitHub gagal.')
  return data
}

function makeTree(files) {
  const root = []
  const folders = new Map()
  for (const file of files) {
    const parts = file.path.split('/')
    let list = root
    let parentPath = ''
    parts.forEach((part, index) => {
      const path = parentPath ? parentPath + '/' + part : part
      if (index === parts.length - 1) list.push({ name: part, path, type: 'blob' })
      else {
        let folder = folders.get(path)
        if (!folder) {
          folder = { name: part, path, type: 'tree', children: [] }
          folders.set(path, folder)
          list.push(folder)
        }
        list = folder.children
      }
      parentPath = path
    })
  }
  const sort = items => items.sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'tree' ? -1 : 1)
  const walk = items => { sort(items); items.forEach(item => item.children && walk(item.children)) }
  walk(root)
  return root
}


function escapeCode(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function highlightCode(source) {
  const escaped = escapeCode(source)
  return escaped.replace(/(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|(&quot;.*?&quot;|".*?"|'.*?')|(\b(?:const|let|var|function|return|if|else|for|while|class|new|import|from|export|default|async|await|try|catch|throw|this|true|false|null|undefined)\b)|(\b\d+(?:\.\d+)?\b)/g, (match, comment, string, keyword, number) => {
    const cls = comment ? 'tok-comment' : string ? 'tok-string' : keyword ? 'tok-keyword' : 'tok-number'
    return '<span class="' + cls + '">' + match + '</span>'
  })
}

function CodeEditor({ value, onChange }) {
  const textarea = useRef(null)
  const code = useMemo(() => highlightCode(value), [value])
  const lines = Math.max(1, value.split('\n').length)
  const syncScroll = () => {
    const node = textarea.current
    const wrap = node?.closest('.studio-code-wrap')
    if (!node || !wrap) return
    const layer = wrap.querySelector('.studio-code-highlight')
    const gutter = wrap.querySelector('.studio-line-numbers')
    if (layer) { layer.scrollTop = node.scrollTop; layer.scrollLeft = node.scrollLeft }
    if (gutter) gutter.scrollTop = node.scrollTop
  }
  return <div className="studio-code-wrap">
    <div className="studio-line-numbers" aria-hidden="true">{Array.from({ length: lines }, (_, i) => <span key={i}>{i + 1}</span>)}</div>
    <div className="studio-code-layer">
      <pre className="studio-code-highlight" aria-hidden="true"><code dangerouslySetInnerHTML={{ __html: code + (value.endsWith('\n') ? ' ' : '') }}/></pre>
      <textarea ref={textarea} value={value} onChange={e => onChange(e.target.value)} onScroll={syncScroll} spellCheck="false" autoCapitalize="off" autoCorrect="off" aria-label="Code editor" autoComplete="off" />
    </div>
  </div>
}

function StudioTerminal({ token, serverId, repoFullName, branch, sessionId, keySignal, ctrlArmed, shiftArmed, altArmed, onModifierConsumed }) {
  const host = useRef(null)
  const terminalRef = useRef(null)
  const socketRef = useRef(null)
  const ctrlModeRef = useRef(false)
  const shiftModeRef = useRef(false)
  const altModeRef = useRef(false)
  const [status, setStatus] = useState('Menunggu koneksi')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!host.current) return
    if (!serverId) { setStatus('Pilih VPS yang sudah terverifikasi untuk memakai terminal pribadi.'); return }
    let socket
    let disposed = false
    let terminalReady = false
    let reconnectTimer = null
    let reconnectAttempt = 0
    let connecting = false
    let heartbeatTimer = null
    let lastPongAt = 0
    let pendingInput = ''
    const term = new XTerminal({ cursorBlink: true, scrollback: 10000, fontSize: 12, fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace', theme: { background: '#090d12', foreground: '#d8e1ed', cursor: '#e5edf8', selectionBackground: '#334155' }, convertEol: false })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host.current)
    terminalRef.current = term
    const resize = () => { try { fit.fit(); const activeSocket = socketRef.current; if (activeSocket?.readyState === WebSocket.OPEN && terminalReady) activeSocket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows })) } catch {} }
    term.onData(data => {
      if (ctrlModeRef.current) { if (/^[a-z]$/i.test(data)) data = String.fromCharCode(data.toUpperCase().charCodeAt(0) - 64); ctrlModeRef.current = false; onModifierConsumed?.('ctrl') }
      else if (shiftModeRef.current) { if (data.length === 1 && /[a-z]/i.test(data)) data = data.toUpperCase(); shiftModeRef.current = false; onModifierConsumed?.('shift') }
      else if (altModeRef.current) { data = String.fromCharCode(27) + data; altModeRef.current = false; onModifierConsumed?.('alt') }
      const activeSocket = socketRef.current
      if (activeSocket?.readyState !== WebSocket.OPEN || !terminalReady) { pendingInput = (pendingInput + data).slice(-16384); return }
      activeSocket.send(JSON.stringify({ type: 'input', data }))
    })
    term.onResize(size => { const activeSocket = socketRef.current; if (activeSocket?.readyState === WebSocket.OPEN && terminalReady) activeSocket.send(JSON.stringify({ type: 'resize', cols: size.cols, rows: size.rows })) })
    const scheduleReconnect = () => {
      if (disposed || reconnectTimer || connecting) return
      const delay = Math.min(15000, 1200 * (2 ** Math.min(reconnectAttempt, 4)))
      reconnectAttempt += 1
      setStatus('Menyambungkan ulang…')
      reconnectTimer = setTimeout(() => { reconnectTimer = null; connect() }, delay)
    }
    const connect = async () => {
      if (disposed || connecting) return
      connecting = true
      try {
        const response = await fetch(API_URL + '/api/terminal/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ serverId, sessionId, repoFullName, branch }) })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Gagal membuka terminal.')
        if (disposed) { connecting = false; return }
        socket = new WebSocket(API_URL.replace(/^http/, 'ws') + '/api/terminal?ticket=' + encodeURIComponent(data.ticket))
        socketRef.current = socket
        connecting = false
        socket.onopen = () => { reconnectAttempt = 0; lastPongAt = Date.now(); setStatus('Terhubung'); setError(''); requestAnimationFrame(() => { resize(); term.focus() }); if (heartbeatTimer) clearInterval(heartbeatTimer); heartbeatTimer = setInterval(() => { const activeSocket = socketRef.current; if (activeSocket?.readyState !== WebSocket.OPEN) return; if (Date.now() - lastPongAt > 50000) { activeSocket.close(); return } activeSocket.send(JSON.stringify({ type: 'ping' })) }, 20000) }
        socket.onmessage = event => {
          try {
            const message = JSON.parse(event.data)
            if (message.type === 'pong') { lastPongAt = Date.now() }
            else if (message.type === 'ready') {
              terminalReady = true
              if (pendingInput) {
                socket.send(JSON.stringify({ type: 'input', data: pendingInput }))
                pendingInput = ''
              }
              setStatus('Terhubung')
              resize()
              term.focus()
            } else if (message.type === 'output') {
              term.write(Uint8Array.from(atob(message.data), c => c.charCodeAt(0)))
            } else if (message.type === 'error') {
              setError(message.message)
              setStatus('Koneksi gagal')
            }
          } catch {}
        }
        socket.onclose = () => { terminalReady = false; if (socketRef.current === socket) socketRef.current = null; if (!disposed) scheduleReconnect() }
        socket.onerror = () => { if (!disposed) setError('Koneksi terminal gagal.') }
      } catch (e) { connecting = false; if (!disposed) { setError(e.message); scheduleReconnect() } }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host.current)
    const onOnline = () => { if (!socketRef.current || socketRef.current.readyState > WebSocket.OPEN) { if (reconnectTimer) clearTimeout(reconnectTimer); reconnectTimer = null; connect() } }
    window.addEventListener('online', onOnline)
    connect()
    return () => { disposed = true; if (reconnectTimer) clearTimeout(reconnectTimer); if (heartbeatTimer) clearInterval(heartbeatTimer); window.removeEventListener('online', onOnline); observer.disconnect(); socketRef.current = null; terminalRef.current = null; try { socket?.close() } catch {}; term.dispose() }
  }, [token, serverId, repoFullName, branch])
  useEffect(() => { ctrlModeRef.current = Boolean(ctrlArmed) }, [ctrlArmed])
  useEffect(() => { shiftModeRef.current = Boolean(shiftArmed) }, [shiftArmed])
  useEffect(() => { altModeRef.current = Boolean(altArmed) }, [altArmed])
  useEffect(() => {
    if (!keySignal?.id) return
    if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify({ type: 'input', data: keySignal.data }))
    terminalRef.current?.focus()
  }, [keySignal])
  return <div className="studio-terminal-panel"><div className="studio-terminal-status"><span className={status === 'Terhubung' ? 'is-connected' : ''}/>{status}</div>{error && <div className="studio-terminal-error">{error}</div>}<div className="studio-terminal-host" ref={host}/></div>
}

function TreeItems({ items, depth = 0, expanded, onToggle, onOpenFile, selectedPath }) {
  return items.map(item => item.type === 'tree'
    ? <div key={item.path}>
        <button className="studio-tree-row" style={{ paddingLeft: 13 + depth * 14 }} onClick={() => onToggle(item.path)}>
          <span className="studio-tree-chevron">{expanded.has(item.path) ? <ChevronRight className="turned" size={13}/> : <ChevronRight size={13}/>}</span>
          {expanded.has(item.path) ? <FolderOpen size={16}/> : <Folder size={16}/>}<span>{item.name}</span>
        </button>
        {expanded.has(item.path) && <TreeItems items={item.children} depth={depth + 1} expanded={expanded} onToggle={onToggle} onOpenFile={onOpenFile} selectedPath={selectedPath}/>}
      </div>
    : <button key={item.path} className={'studio-tree-row studio-tree-file' + (selectedPath === item.path ? ' selected' : '')} style={{ paddingLeft: 31 + depth * 14 }} onClick={() => onOpenFile(item)}>
        <FileCode2 size={15}/><span>{item.name}</span>
      </button>)
}

export default function CloudStudio({ token, terminalServerId, sidebarOpen, backSignal, powerOffSignal, onTerminalStateChange, onSidebarOpenChange, onWorkspaceChange, onBackToRepos }) {
  const [repos, setRepos] = useState([])
  const [repo, setRepo] = useState(null)
  const [branch, setBranch] = useState('')
  const [branches, setBranches] = useState([])
  const [tree, setTree] = useState([])
  const [file, setFile] = useState(null)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [stage, setStage] = useState('repos')
  const [expanded, setExpanded] = useState(() => new Set())
  const [pullDistance, setPullDistance] = useState(0)
  const [openFiles, setOpenFiles] = useState([])
  const [terminalOpen, setTerminalOpen] = useState(false)
  const [ctrlArmed, setCtrlArmed] = useState(false)
  const [shiftArmed, setShiftArmed] = useState(false)
  const [altArmed, setAltArmed] = useState(false)
  const [keySignal, setKeySignal] = useState(null)
  const sendTerminalKey = data => setKeySignal({ id: Date.now() + Math.random(), data })
  const consumeModifier = type => { if (type === 'ctrl') setCtrlArmed(false); if (type === 'shift') setShiftArmed(false); if (type === 'alt') setAltArmed(false) }
  const terminalSessionId = 'session-cloud-' + ((repo?.full_name || '') + '-' + branch).replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 60)
  const [branchMenuOpen, setBranchMenuOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const touchStart = useRef(null)
  const pullActive = useRef(false)

  const filteredTree = useMemo(() => tree.filter(item => item.path.toLowerCase().includes(query.toLowerCase())), [tree, query])
  const folderTree = useMemo(() => makeTree(tree), [tree])
  const dirty = Boolean(file && draft !== file.content)

  useEffect(() => {
    if (!file || !repo || !dirty) return
    const key = 'vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + file.path
    const timer = setTimeout(() => localStorage.setItem(key, draft), 250)
    return () => clearTimeout(timer)
  }, [draft, dirty, file?.path, repo?.full_name, branch])

  const loadRepos = useCallback(async () => {
    if (!token) return
    setBusy(true); setError('')
    try {
      const data = await request('/api/github/repos', token)
      setRepos(data.repositories || [])
      setNotice(data.repositories?.length ? '' : 'Belum ada repository yang diizinkan untuk VpsX Cloud Studio.')
    } catch (e) { setError(e.message) } finally { setBusy(false); setRefreshing(false); setPullDistance(0) }
  }, [token])

  useEffect(() => { loadRepos() }, [loadRepos])
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible' && stage === 'repos') loadRepos() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [loadRepos, stage])

  useEffect(() => { onTerminalStateChange?.(terminalOpen && stage === 'editor', terminalOpen && repo ? terminalSessionId : '') }, [terminalOpen, stage, terminalSessionId])

  useEffect(() => {
    if (stage === 'repos') onWorkspaceChange(false, '')
    else if (repo) onWorkspaceChange(true, repo.name)
  }, [stage, repo?.name])

  useEffect(() => {
    if (!backSignal) return
    setStage('repos'); setRepo(null); setFile(null); setDraft(''); setQuery('')
    onSidebarOpenChange(false)
    onBackToRepos()
  }, [backSignal])

  useEffect(() => {
    if (!sidebarOpen) return
    const close = event => { if (event.key === 'Escape') onSidebarOpenChange(false) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [sidebarOpen, onSidebarOpenChange])

  const loadTree = async (item, ref) => {
    setBusy(true); setError('')
    try {
      const data = await request('/api/github/repos/' + encodeURIComponent(item.full_name.split('/')[0]) + '/' + encodeURIComponent(item.name) + '/tree?branch=' + encodeURIComponent(ref), token)
      setTree(data.tree || [])
      setFile(null); setDraft(''); setExpanded(new Set())
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const openRepo = async item => {
    setBusy(true); setError(''); setNotice('')
    try {
      const data = await request('/api/github/repos/' + encodeURIComponent(item.full_name.split('/')[0]) + '/' + encodeURIComponent(item.name) + '/branches', token)
      setRepo(item); setBranches(data.branches || [])
      const defaultBranch = item.default_branch || data.branches?.[0]?.name || 'main'
      setBranch(defaultBranch); setStage('workspace')
      await loadTree(item, defaultBranch)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const goBack = () => {
    setStage('repos'); setRepo(null); setFile(null); setDraft('')
    onSidebarOpenChange(false); onBackToRepos()
  }

  const toggleFolder = path => setExpanded(current => {
    const next = new Set(current)
    if (next.has(path)) next.delete(path)
    else next.add(path)
    return next
  })

  const saveFile = async () => {
    if (!file || !repo || !dirty || saving) return
    const target = { ...file }
    const content = draft
    const storageKey = 'vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + target.path
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const data = await request('/api/github/repos/' + encodeURIComponent(repo.full_name.split('/')[0]) + '/' + encodeURIComponent(repo.name) + '/file', token, {
        method: 'PUT',
        body: JSON.stringify({
          path: target.path,
          branch,
          content,
          sha: target.sha,
          message: 'Update ' + target.path + ' from VpsX Cloud Studio'
        })
      })
      if (!data.sha) throw new Error('GitHub tidak mengembalikan SHA file yang baru.')
      setFile(current => current?.path === target.path ? { ...current, sha: data.sha, content } : current)
      if (draft === content) localStorage.removeItem(storageKey)
      else localStorage.setItem(storageKey, draft)
      setNotice('Tersimpan di GitHub')
    } catch (e) {
      setError(e.message || 'Gagal menyimpan file ke GitHub.')
    } finally {
      setSaving(false)
    }
  }

  const openFile = async item => {
    setBusy(true); setError('')
    try {
      const data = await request('/api/github/repos/' + encodeURIComponent(repo.full_name.split('/')[0]) + '/' + encodeURIComponent(repo.name) + '/file?path=' + encodeURIComponent(item.path) + '&branch=' + encodeURIComponent(branch), token)
      setFile({ path: item.path, sha: data.sha, content: data.content })
      setOpenFiles(current => current.some(entry => entry.path === item.path) ? current : [...current, { path: item.path, name: item.name }])
      setTerminalOpen(false)
      const saved = localStorage.getItem('vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + item.path)
      setDraft(saved !== null ? saved : data.content)
      setStage('editor')
      onSidebarOpenChange(false)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const onTouchStart = event => {
    if (stage !== 'repos' || window.scrollY > 2 || refreshing) return
    touchStart.current = event.touches[0].clientY
    pullActive.current = true
  }
  const onTouchMove = event => {
    if (!pullActive.current || touchStart.current === null) return
    setPullDistance(Math.max(0, Math.min(104, (event.touches[0].clientY - touchStart.current) * .58)))
  }
  const onTouchEnd = () => {
    if (!pullActive.current) return
    pullActive.current = false
    if (pullDistance >= 58) { setRefreshing(true); loadRepos() }
    else setPullDistance(0)
    touchStart.current = null
  }

  return <section className={stage === 'repos' ? "cloud-studio is-repo-list" : "cloud-studio"} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
    {stage === 'repos' && <div className="studio-repo-page">
      <div className="studio-pull-indicator" style={{ height: pullDistance, opacity: pullDistance > 4 || refreshing ? 1 : 0 }}>
        <RefreshCw size={19} style={{ transform: 'rotate(' + (-pullDistance * 5) + 'deg)' }} className={refreshing ? 'studio-refresh-spin' : ''}/>
      </div>
      <div className="studio-repo-list">
        {repos.map(item => <button className="studio-repo-row" key={item.id} onClick={() => openRepo(item)} disabled={busy}>
          <span className="studio-file-icon"><Github size={18}/></span><span><strong>{item.name}</strong><small>{item.full_name}</small></span><ChevronRight size={17}/>
        </button>)}
        {!repos.length && <div className="studio-empty"><Folder size={25}/><span>{busy ? 'Memuat repository...' : 'Belum ada repository yang terhubung ke VpsX.'}</span></div>}
      </div>
      {error && <div className="studio-message error">{error}</div>}
      {notice && <div className="studio-message">{notice}</div>}
    </div>}

    {stage !== 'repos' && repo && <div className="studio-workspace">
      
      {stage === 'workspace' && <div className="studio-workspace-empty">
        {busy ? <LoaderCircle className="spin" size={22}/> : <Folder size={25}/>}
        <strong>{busy ? 'Memuat repository...' : repo.full_name}</strong>
        <span>Buka menu folder di header untuk menelusuri file dan folder repository.</span>
      </div>}
      {stage === 'editor' && (file || terminalOpen) && <div className="studio-editor">
        {terminalOpen ? <StudioTerminal token={token} serverId={terminalServerId} repoFullName={repo.full_name} branch={branch} sessionId={terminalSessionId} keySignal={keySignal} ctrlArmed={ctrlArmed} shiftArmed={shiftArmed} altArmed={altArmed} onModifierConsumed={consumeModifier}/> : file ? <CodeEditor value={draft} onChange={setDraft}/> : null}
        <div className="studio-bottom-dock">
          {terminalOpen && <div className="studio-terminal-keybar" onPointerDown={event => { if (event.target.closest('button')) event.preventDefault() }}>
            <button className={ctrlArmed ? 'armed' : ''} onClick={() => {setCtrlArmed(v => !v);setShiftArmed(false);setAltArmed(false)}}>Ctrl</button>
            <button className={altArmed ? 'armed' : ''} onClick={() => {setAltArmed(v => !v);setCtrlArmed(false);setShiftArmed(false)}}>Alt</button>
            <button onClick={() => sendTerminalKey('\u001b')}>Esc</button>
            <button onClick={() => sendTerminalKey('\u001b[A')}>↑</button>
            <button onClick={() => sendTerminalKey('\u001b[B')}>↓</button>
            <button onClick={() => sendTerminalKey('\u001b[D')}>←</button>
            <button onClick={() => sendTerminalKey('\u001b[C')}>→</button>
            <button onClick={() => sendTerminalKey('\u001b[H')}>Home</button>
            <button onClick={() => sendTerminalKey('\u001b[F')}>End</button>
            <button onClick={() => sendTerminalKey('\t')}>Tab</button>
            <button className={shiftArmed ? 'armed' : ''} onClick={() => {setShiftArmed(v => !v);setCtrlArmed(false);setAltArmed(false)}}>Shift</button>
            <button onClick={() => sendTerminalKey('\r')}>Enter</button>
          </div>}
          <div className="studio-open-tabs">
          {openFiles.map(item => {
            const active = !terminalOpen && file?.path === item.path
            return <div className={'studio-file-tab' + (active ? ' active' : '')} key={item.path}>
              <button className={active ? 'active' : ''} onClick={() => openFile({ path: item.path, name: item.name })}>
                <FileCode2 size={13}/><span>{item.name}</span>
                {active && <span className={'studio-save-indicator' + (dirty ? ' is-dirty' : '')} title={dirty ? 'Belum disimpan' : 'Tersimpan di GitHub'}>{dirty ? <CircleDot size={9}/> : <Check size={10}/>}</span>}
              </button>
              {active && <button className="studio-save-button" onClick={saveFile} disabled={!dirty || saving} aria-label="Simpan file ke GitHub" title={saving ? 'Menyimpan ke GitHub…' : dirty ? 'Simpan ke GitHub' : 'Sudah tersimpan di GitHub'}>
                {saving ? <LoaderCircle size={15} className="spin"/> : <Save size={15}/>}
              </button>}
            </div>
          })}
          <button className={terminalOpen ? 'active studio-terminal-tab' : 'studio-terminal-tab'} onClick={() => {setTerminalOpen(true);setStage('editor')}}><TerminalIcon size={14}/><span>Terminal</span></button>
        </div></div>
      </div>}
    </div>}

    {stage !== 'repos' && repo && <div className={sidebarOpen ? "studio-sidebar-backdrop is-open" : "studio-sidebar-backdrop"} aria-hidden={!sidebarOpen} onClick={() => onSidebarOpenChange(false)}>
      <aside className="studio-file-sidebar" onClick={event => event.stopPropagation()}>
        <div className="studio-sidebar-heading"><div><strong>{repo.name}</strong><small>Explorer</small></div></div>
        <div className="studio-sidebar-search"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari file..."/></div>
        <div className="studio-tree-list">
          {query ? filteredTree.map(item => <button className={'studio-tree-row studio-tree-file' + (file?.path === item.path ? ' selected' : '')} key={item.path} onClick={() => openFile(item)}><FileCode2 size={15}/><span>{item.path}</span></button>)
            : folderTree.length ? <TreeItems items={folderTree} expanded={expanded} onToggle={toggleFolder} onOpenFile={openFile} selectedPath={file?.path}/>
            : <div className="studio-empty"><Folder size={22}/><span>{busy ? 'Memuat file...' : 'Repository ini kosong.'}</span></div>}
        </div>
        <div className="studio-sidebar-branch"><button className="studio-branch-select" onClick={() => setBranchMenuOpen(value => !value)}><GitBranch size={15}/><span>{branch}</span><ChevronRight size={13}/></button><button className="studio-terminal-round" aria-label="Buka terminal" onClick={() => {setStage('editor');setTerminalOpen(true);onSidebarOpenChange(false)}}><TerminalIcon size={17}/></button></div>{branchMenuOpen && <div className="studio-branch-menu">{branches.map(item => <button key={item.name} className={item.name === branch ? 'active' : ''} onClick={() => {setBranchMenuOpen(false);setBranch(item.name);setOpenFiles([]);setFile(null);setStage('workspace');loadTree(repo,item.name)}}>{item.name}</button>)}</div>}
      </aside>
    </div>}
    {error && stage !== 'repos' && <div className="studio-message error">{error}</div>}
    {notice && stage !== 'repos' && <div className="studio-message success">{notice}</div>}
  </section>
}
