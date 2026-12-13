import { useCallback, useEffect, useMemo, useState } from 'react'
import { Github, Folder, FileCode2, Search, RefreshCw, Save, GitBranch, ChevronRight, LoaderCircle, ExternalLink, Code2 } from 'lucide-react'

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\\/$/, '')

async function request(path, token, options = {}) {
  const response = await fetch(API_URL + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...(options.headers || {}) }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Permintaan GitHub gagal.')
  return data
}

export default function CloudStudio({ token }) {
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

  const filteredTree = useMemo(() => tree.filter(item => item.path.toLowerCase().includes(query.toLowerCase())), [tree, query])
  const dirty = Boolean(file && draft !== file.content)

  const loadRepos = useCallback(async () => {
    if (!token) return
    setBusy(true); setError('')
    try {
      const data = await request('/api/github/repos', token)
      setRepos(data.repositories || [])
      setRepo(current => (data.repositories || []).find(item => item.full_name === current?.full_name) || null)
      if (!data.repositories?.length) setNotice('Belum ada repository yang diizinkan untuk VpsX Cloud Studio.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }, [token])

  useEffect(() => { loadRepos() }, [loadRepos])
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') loadRepos() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [loadRepos])

  const loadTree = async (item, ref) => {
    setBusy(true); setError('')
    try {
      const data = await request('/api/github/repos/' + encodeURIComponent(item.full_name.split('/')[0]) + '/' + encodeURIComponent(item.name) + '/tree?branch=' + encodeURIComponent(ref), token)
      setTree(data.tree || [])
      setFile(null); setDraft('')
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

  const openFile = async item => {
    setBusy(true); setError('')
    try {
      const data = await request('/api/github/repos/' + encodeURIComponent(repo.full_name.split('/')[0]) + '/' + encodeURIComponent(repo.name) + '/file?path=' + encodeURIComponent(item.path) + '&branch=' + encodeURIComponent(branch), token)
      setFile({ path: item.path, sha: data.sha, content: data.content })
      const saved = localStorage.getItem('vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + item.path)
      setDraft(saved !== null ? saved : data.content)
      setStage('editor')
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

  return <section className="cloud-studio">
    {stage === 'repos' && <div className="studio-panel">
      <div className="studio-intro"><span><Github size={25}/></span><h2>GitHub repositories</h2><p>Repository yang sudah diberi akses ke VpsX Cloud Studio akan muncul di sini.</p></div>
      {repos.map(item => <button className="studio-repo-row" key={item.id} onClick={() => openRepo(item)}><span className="studio-file-icon"><Github size={18}/></span><span><strong>{item.name}</strong><small>{item.description || item.full_name}</small></span><ChevronRight size={17}/></button>)}
      {!repos.length && <div className="studio-empty"><Folder size={25}/><span>{busy ? 'Memeriksa koneksi GitHub...' : 'Belum ada repository terhubung. Gunakan Connect pada header untuk memilih repository.'}</span></div>}
      <div className="studio-repo-actions"><button className="studio-secondary" onClick={loadRepos} disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : <RefreshCw size={16}/>} Refresh</button><a href="https://github.com/apps/vpsx-cloud-studio/installations/new" target="_blank" rel="noreferrer"><ExternalLink size={15}/> GitHub App</a></div>
    </div>}

    {stage === 'workspace' && repo && <div className="studio-workspace">
      <div className="studio-repo-meta"><div><strong>{repo.name}</strong><small>{repo.full_name}</small></div><a href={repo.html_url} target="_blank" rel="noreferrer" aria-label="Open GitHub"><ExternalLink size={17}/></a></div>
      <label className="studio-branch"><GitBranch size={16}/><select value={branch} onChange={e => {setBranch(e.target.value);loadTree(repo,e.target.value)}}>{branches.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
      <div className="studio-file-search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari file..."/></div>
      <div className="studio-file-list">{filteredTree.map(item => <button key={item.path} onClick={() => openFile(item)}><FileCode2 size={16}/><span>{item.path}</span><ChevronRight size={15}/></button>)}</div>
      <div className="studio-footer-note">Repository terhubung melalui GitHub App VpsX. Perubahan akan langsung di-commit ke branch yang dipilih.</div>
    </div>}

    {stage === 'editor' && file && <div className="studio-editor">
      <div className="studio-editor-file"><button onClick={() => setStage('workspace')}><Folder size={16}/></button><span>{file.path}</span>{dirty && <i/>}</div>
      <textarea spellCheck="false" autoCapitalize="off" autoCorrect="off" value={draft} onChange={e => setDraft(e.target.value)} aria-label="Code editor"/>
      <label className="studio-commit-message">Commit message<input value={commitMessage} onChange={e => setCommitMessage(e.target.value)} maxLength={200}/></label>
      <div className="studio-editor-actions"><button className="studio-secondary" onClick={saveDraft}><Save size={16}/> Save draft</button><button className="studio-primary" onClick={pushFile} disabled={busy || !dirty}>{busy ? <LoaderCircle className="spin" size={16}/> : <Github size={16}/>} Commit & push</button></div>
      <p className="studio-hint">Commit menggunakan izin repository dari GitHub App. Private Key tetap berada di backend VPS.</p>
    </div>}
    {error && <div className="studio-message error">{error}</div>}
    {notice && <div className="studio-message success">{notice}</div>}
  </section>
}
