import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Github, Folder, FileCode2, Search, RefreshCw, Save, GitBranch, ChevronRight, LoaderCircle, LockKeyhole, ExternalLink, Code2 } from 'lucide-react'

const API = 'https://api.github.com'
const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }

async function github(path, token) {
  const response = await fetch(API + path, { headers: { ...headers, ...(token ? { Authorization: 'Bearer ' + token } : {}) } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message || 'GitHub request failed')
  return data
}

export default function CloudStudio({ onBack }) {
  const [owner, setOwner] = useState('')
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
  const [token, setToken] = useState('')
  const [commitMessage, setCommitMessage] = useState('Update from VpsX Cloud Studio')
  const [showConnect, setShowConnect] = useState(false)
  const [stage, setStage] = useState('repos')

  const filteredTree = useMemo(() => tree.filter(item => item.path.toLowerCase().includes(query.toLowerCase())), [tree, query])
  const dirty = Boolean(file && draft !== file.content)

  const loadRepos = async () => {
    if (!owner.trim()) return
    setBusy(true); setError(''); setNotice('')
    try {
      const data = await github('/users/' + encodeURIComponent(owner.trim()) + '/repos?per_page=100&sort=updated')
      setRepos(data); setRepo(null); setFile(null); setStage('repos')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const openRepo = async item => {
    setBusy(true); setError('')
    try {
      const [meta, list] = await Promise.all([
        github('/repos/' + item.full_name),
        github('/repos/' + item.full_name + '/branches?per_page=100')
      ])
      setRepo(meta); setBranches(list); setBranch(meta.default_branch); setStage('workspace')
      await loadTree(item.full_name, meta.default_branch)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const loadTree = async (fullName, ref) => {
    setBusy(true); setError('')
    try {
      const data = await github('/repos/' + fullName + '/git/trees/' + encodeURIComponent(ref) + '?recursive=1')
      setTree((data.tree || []).filter(item => item.type === 'blob').slice(0, 1500))
      setFile(null); setDraft('')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const openFile = async item => {
    setBusy(true); setError('')
    try {
      const data = await github('/repos/' + repo.full_name + '/contents/' + item.path + '?ref=' + encodeURIComponent(branch))
      if (data.encoding !== 'base64') throw new Error('Format file tidak didukung editor.')
      const bytes = Uint8Array.from(atob(data.content.replace(/\n/g, '')), c => c.charCodeAt(0))
      const content = new TextDecoder().decode(bytes)
      setFile({ path: item.path, sha: data.sha, content }); setDraft(content); setStage('editor')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const saveDraft = () => {
    if (!file || !repo) return
    localStorage.setItem('vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + file.path, draft)
    setNotice('Draft tersimpan di perangkat. Hubungkan GitHub untuk commit ke repository.')
  }

  const pushFile = async () => {
    if (!file || !repo || !token.trim()) { setShowConnect(true); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch(API + '/repos/' + repo.full_name + '/contents/' + file.path, {
        method: 'PUT',
        headers: { ...headers, Authorization: 'Bearer ' + token.trim(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: commitMessage.trim() || 'Update from VpsX Cloud Studio', content: btoa(unescape(encodeURIComponent(draft))), sha: file.sha, branch })
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || 'Commit gagal. Periksa akses token dan branch protection.')
      setFile({ path: file.path, sha: data.content.sha, content: draft })
      setNotice('Perubahan berhasil di-commit ke GitHub.')
      setShowConnect(false)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  useEffect(() => {
    if (file && repo) {
      const saved = localStorage.getItem('vpsx_studio_draft:' + repo.full_name + ':' + branch + ':' + file.path)
      if (saved !== null && saved !== file.content) setDraft(saved)
    }
  }, [file?.path, repo?.full_name, branch])

  return <section className="cloud-studio">
    <div className="studio-topline">
      <button className="studio-icon-button" onClick={stage === 'editor' ? () => setStage('workspace') : stage === 'workspace' ? () => setStage('repos') : onBack} aria-label="Kembali"><ArrowLeft size={19}/></button>
      <div className="studio-heading"><strong>Cloud Studio</strong><small>{repo ? repo.full_name + ' · ' + branch : 'GitHub workspace'}</small></div>
      <button className="studio-icon-button" onClick={() => repo && loadTree(repo.full_name, branch)} disabled={!repo || busy} aria-label="Refresh"><RefreshCw size={18}/></button>
    </div>

    {stage === 'repos' && <div className="studio-panel">
      <div className="studio-intro"><span><Github size={25}/></span><h2>GitHub repositories</h2><p>Pilih repository publik untuk membuka file dan membuat draft perubahan.</p></div>
      <form className="studio-search" onSubmit={e => {e.preventDefault();loadRepos()}}>
        <input value={owner} onChange={e => setOwner(e.target.value)} placeholder="Username atau organisasi GitHub" autoCapitalize="none"/>
        <button disabled={busy || !owner.trim()}>{busy ? <LoaderCircle className="spin" size={17}/> : <Search size={17}/>}</button>
      </form>
      {repos.map(item => <button className="studio-repo-row" key={item.id} onClick={() => openRepo(item)}><span className="studio-file-icon"><Github size={18}/></span><span><strong>{item.name}</strong><small>{item.description || item.full_name}</small></span><ChevronRight size={17}/></button>)}
      {!repos.length && <div className="studio-empty"><Folder size={25}/><span>Masukkan username GitHub untuk menampilkan repository publik.</span></div>}
    </div>}

    {stage === 'workspace' && repo && <div className="studio-workspace">
      <div className="studio-repo-meta"><div><strong>{repo.name}</strong><small>{repo.description || repo.full_name}</small></div><a href={repo.html_url} target="_blank" rel="noreferrer" aria-label="Open GitHub"><ExternalLink size={17}/></a></div>
      <label className="studio-branch"><GitBranch size={16}/><select value={branch} onChange={e => {setBranch(e.target.value);loadTree(repo.full_name,e.target.value)}}>{branches.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
      <div className="studio-file-search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari file..."/></div>
      <div className="studio-file-list">{filteredTree.map(item => <button key={item.path} onClick={() => openFile(item)}><FileCode2 size={16}/><span>{item.path}</span><ChevronRight size={15}/></button>)}</div>
      <div className="studio-footer-note">Workspace read-only untuk repository publik. Draft dapat disimpan lokal; commit memerlukan otorisasi GitHub.</div>
    </div>}

    {stage === 'editor' && file && <div className="studio-editor">
      <div className="studio-editor-file"><button onClick={() => setStage('workspace')}><Folder size={16}/></button><span>{file.path}</span>{dirty && <i/>}</div>
      <textarea spellCheck="false" autoCapitalize="off" autoCorrect="off" value={draft} onChange={e => setDraft(e.target.value)} aria-label="Code editor"/>
      <div className="studio-editor-actions"><button className="studio-secondary" onClick={saveDraft}><Save size={16}/> Save draft</button><button className="studio-primary" onClick={pushFile} disabled={busy || !dirty}>{busy ? <LoaderCircle className="spin" size={16}/> : <Github size={16}/>} Commit & push</button></div>
      <p className="studio-hint">Save draft menyimpan perubahan di perangkat ini. Commit & push memerlukan akses tulis GitHub.</p>
    </div>}

    {showConnect && <div className="studio-connect-backdrop" onClick={() => setShowConnect(false)}><section className="studio-connect-sheet" onClick={e => e.stopPropagation()}><div><LockKeyhole size={20}/><strong>GitHub write access</strong></div><p>Masukkan fine-grained personal access token yang hanya diberi akses Contents: Read and write untuk repository ini. Token hanya disimpan di memori halaman dan tidak masuk localStorage.</p><input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} placeholder="github_pat_..."/><label>Commit message<input value={commitMessage} onChange={e => setCommitMessage(e.target.value)}/></label><button className="studio-primary" onClick={pushFile} disabled={!token.trim() || busy}>Authorize & push</button></section></div>}
    {error && <div className="studio-message error">{error}</div>}
    {notice && <div className="studio-message success">{notice}</div>}
  </section>
}
