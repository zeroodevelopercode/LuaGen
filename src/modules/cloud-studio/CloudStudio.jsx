import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Github, Folder, FolderOpen, FileCode2, Search, Save, GitBranch, ChevronRight, LoaderCircle, ExternalLink, RefreshCw } from 'lucide-react'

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

export default function CloudStudio({ token, sidebarOpen, backSignal, onSidebarOpenChange, onWorkspaceChange, onBackToRepos }) {
  const [repos, setRepos] = useState([])
  const [repo, setRepo] = useState(null)
  const [branch, setBranch] = useState('')
  const [branches, setBranches] = useState([])
  const [tree, setTree] = useState([])
  const [file, setFile] = useState(null)
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [stage, setStage] = useState('repos')
  const [commitMessage, setCommitMessage] = useState('Update from VpsX Cloud Studio')
  const [expanded, setExpanded] = useState(() => new Set())
  const [pullDistance, setPullDistance] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const touchStart = useRef(null)
  const pullActive = useRef(false)

  const filteredTree = useMemo(() => tree.filter(item => item.path.toLowerCase().includes(query.toLowerCase())), [tree, query])
  const folderTree = useMemo(() => makeTree(tree), [tree])
  const dirty = Boolean(file && draft !== file.content)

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

  const openFile = async item => {
    setBusy(true); setError('')
    try {
      const data = await request('/api/github/repos/' + encodeURIComponent(repo.full_name.split('/')[0]) + '/' + encodeURIComponent(repo.name) + '/file?path=' + encodeURIComponent(item.path) + '&branch=' + encodeURIComponent(branch), token)
      setFile({ path: item.path, sha: data.sha, content: data.content })
      const saved = localStorage.getItem('vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + item.path)
      setDraft(saved !== null ? saved : data.content)
      setStage('editor')
      onSidebarOpenChange(false)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const saveDraft = () => {
    if (!file || !repo) return
    localStorage.setItem('vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + file.path, draft)
    setNotice('Draft tersimpan di perangkat.')
  }

  const pushFile = async () => {
    if (!file || !repo) return
    setBusy(true); setError(''); setNotice('')
    try {
      const data = await request('/api/github/repos/' + encodeURIComponent(repo.full_name.split('/')[0]) + '/' + encodeURIComponent(repo.name) + '/file', token, {
        method: 'PUT',
        body: JSON.stringify({ path: file.path, branch, content: draft, sha: file.sha, message: commitMessage })
      })
      setFile({ ...file, sha: data.sha, content: draft })
      localStorage.removeItem('vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + file.path)
      setNotice('Perubahan berhasil di-commit ke GitHub.')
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

  return <section className="cloud-studio" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
    {stage === 'repos' && <div className="studio-repo-page">
      <div className="studio-pull-indicator" style={{ height: pullDistance, opacity: pullDistance > 4 || refreshing ? 1 : 0 }}>
        <RefreshCw size={19} style={{ transform: 'rotate(' + (pullDistance * 5) + 'deg)' }} className={refreshing ? 'spin' : ''}/>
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
      <div className="studio-workspace-toolbar">
        <div className="studio-branch"><GitBranch size={16}/><select value={branch} onChange={e => {setBranch(e.target.value);loadTree(repo,e.target.value)}}>{branches.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select></div>
        <a href={repo.html_url} target="_blank" rel="noreferrer" aria-label="Open GitHub"><ExternalLink size={17}/></a>
      </div>
      {stage === 'workspace' && <div className="studio-workspace-empty">
        {busy ? <LoaderCircle className="spin" size={22}/> : <Folder size={25}/>}
        <strong>{busy ? 'Memuat repository...' : repo.full_name}</strong>
        <span>Buka menu folder di header untuk menelusuri file dan folder repository.</span>
      </div>}
      {stage === 'editor' && file && <div className="studio-editor">
        <div className="studio-editor-file"><button onClick={() => {setStage('workspace');onSidebarOpenChange(false)}}><Folder size={16}/></button><span>{file.path}</span>{dirty && <i/>}</div>
        <textarea spellCheck="false" autoCapitalize="off" autoCorrect="off" value={draft} onChange={e => setDraft(e.target.value)} aria-label="Code editor"/>
        <label className="studio-commit-message">Commit message<input value={commitMessage} onChange={e => setCommitMessage(e.target.value)} maxLength={200}/></label>
        <div className="studio-editor-actions"><button className="studio-secondary" onClick={saveDraft}><Save size={16}/> Save draft</button><button className="studio-primary" onClick={pushFile} disabled={busy || !dirty}>{busy ? <LoaderCircle className="spin" size={16}/> : <Github size={16}/>} Commit & push</button></div>
        <p className="studio-hint">Perubahan akan di-commit ke branch yang dipilih.</p>
      </div>}
    </div>}

    {stage !== 'repos' && repo && sidebarOpen && <div className="studio-sidebar-backdrop" onClick={() => onSidebarOpenChange(false)}>
      <aside className="studio-file-sidebar" onClick={event => event.stopPropagation()}>
        <div className="studio-sidebar-heading"><div><strong>{repo.name}</strong><small>{branch}</small></div><button aria-label="Tutup daftar file" onClick={() => onSidebarOpenChange(false)}>×</button></div>
        <div className="studio-sidebar-search"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari file..."/></div>
        <div className="studio-tree-list">
          {query ? filteredTree.map(item => <button className={'studio-tree-row studio-tree-file' + (file?.path === item.path ? ' selected' : '')} key={item.path} onClick={() => openFile(item)}><FileCode2 size={15}/><span>{item.path}</span></button>)
            : folderTree.length ? <TreeItems items={folderTree} expanded={expanded} onToggle={toggleFolder} onOpenFile={openFile} selectedPath={file?.path}/>
            : <div className="studio-empty"><Folder size={22}/><span>{busy ? 'Memuat file...' : 'Repository ini kosong.'}</span></div>}
        </div>
      </aside>
    </div>}
    {error && stage !== 'repos' && <div className="studio-message error">{error}</div>}
    {notice && stage !== 'repos' && <div className="studio-message success">{notice}</div>}
  </section>
}
