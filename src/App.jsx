import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, Braces, Check, Code2, Copy, Download, FileCode2, Layers3,
  MoreHorizontal, Play, Plus, Search, Settings2, Sparkles, Trash2, Upload, X, Zap
} from 'lucide-react'

const catalog = [
  { type: 'event', title: 'Event', detail: 'Pemicu script', icon: Activity, color: 'violet' },
  { type: 'command', title: 'Command', detail: 'Command chat SA-MP', icon: Zap, color: 'orange' },
  { type: 'function', title: 'Function', detail: 'Fungsi Lua', icon: Braces, color: 'blue' },
  { type: 'input', title: 'Input', detail: 'Ambil teks dari pemain', icon: Settings2, color: 'green' },
  { type: 'condition', title: 'Condition', detail: 'Percabangan if / else', icon: Layers3, color: 'pink' },
  { type: 'notify', title: 'Notification', detail: 'Notifikasi lokal', icon: Sparkles, color: 'cyan' },
  { type: 'run', title: 'Lua code', detail: 'Potongan kode Lua', icon: Code2, color: 'blue' }
]
const templates = {
  event: ['On script start', 'Saat script dimulai', '-- Script started'],
  command: ['Register command', '/hello', '-- TODO: daftarkan command dengan API MonetLoader yang sesuai'],
  function: ['Create function', 'myFunction()', 'local function myFunction()\n  -- Add logic here\nend'],
  input: ['Show input dialog', 'Masukkan teks', 'local inputText = ""'],
  condition: ['If condition', 'isReady == true', 'if isReady then\n  -- Add logic here\nend'],
  notify: ['Show notification', 'Hello from LuaForge', '-- TODO: gunakan API notifikasi MonetLoader yang terverifikasi'],
  run: ['Run Lua code', 'print("Hello")', 'print("Hello from LuaForge")']
}
const initialProject = { name: 'Untitled script', blocks: [] }

function buildLua(blocks) {
  return '-- Generated with LuaForge\n-- Periksa nama API dengan versi MonetLoader yang kamu gunakan.\n\n' +
    blocks.map((b) => '-- ' + b.title.replace(/[\\r\\n]+/g, ' ') + '\\n' + (b.code || '-- Empty block')).join('\n\n') + '\n'
}

export default function App() {
  const [project, setProject] = useState(() => {
    try { const saved = JSON.parse(localStorage.getItem('luaforge-project')); return saved?.blocks ? saved : initialProject }
    catch { return initialProject }
  })
  const [page, setPage] = useState('canvas')
  const [selectedId, setSelectedId] = useState(null)
  const [query, setQuery] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [testValue, setTestValue] = useState('')
  const [testLines, setTestLines] = useState(['LuaForge test mode', 'Simulasi input SA-MP. Script Lua tidak dieksekusi di browser.'])
  const [toast, setToast] = useState('')
  const importRef = useRef(null)
  const lua = useMemo(() => buildLua(project.blocks), [project.blocks])
  const selected = project.blocks.find(b => b.id === selectedId)
  const filtered = catalog.filter(b => (b.title + ' ' + b.detail).toLowerCase().includes(query.toLowerCase()))

  useEffect(() => { localStorage.setItem('luaforge-project', JSON.stringify(project)) }, [project])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 1900); return () => clearTimeout(t) }, [toast])

  function addBlock(type) {
    const [title, detail, code] = templates[type]
    const block = { id: crypto.randomUUID(), type, title, detail, code }
    setProject(p => ({ ...p, blocks: [...p.blocks, block] }))
    setSelectedId(block.id)
    setEditorOpen(true)
    setToast('Block ditambahkan')
  }
  function updateBlock(field, value) {
    setProject(p => ({ ...p, blocks: p.blocks.map(b => b.id === selectedId ? { ...b, [field]: value } : b) }))
  }
  function removeBlock(id) {
    setProject(p => ({ ...p, blocks: p.blocks.filter(b => b.id !== id) }))
    if (selectedId === id) { setSelectedId(null); setEditorOpen(false) }
  }
  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }))
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
  }
  function exportLua() {
    const name = (project.name || 'luaforge').toLowerCase().replace(/[^a-z0-9-_]+/g, '-')
    download(name + '.lua', lua, 'text/plain;charset=utf-8'); setMenuOpen(false); setToast('File .lua diekspor')
  }
  function exportJson() {
    download('luaforge-project.json', JSON.stringify(project, null, 2), 'application/json')
    setMenuOpen(false); setToast('Project diekspor')
  }
  function importJson(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const value = JSON.parse(String(reader.result))
        if (!Array.isArray(value.blocks)) throw new Error()
        setProject({ name: value.name || 'Imported script', blocks: value.blocks })
        setSelectedId(null); setToast('Project diimpor')
      } catch { setToast('File project tidak valid') }
    }
    reader.readAsText(file); setMenuOpen(false)
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText(lua); setToast('Kode disalin') }
    catch { setToast('Clipboard tidak tersedia') }
    setMenuOpen(false)
  }
  function submitTest() {
    const value = testValue.trim()
    if (!value) return
    setTestLines(lines => [...lines, '> ' + value, value === '/help' ? 'Perintah: /help, /clear, /preview' : value === '/preview' ? lua : 'Input diterima: ' + value])
    setTestValue('')
  }

  return <div className="app-shell">
    <main className="screen">
      {page === 'canvas' && <section className="canvas-page">
        {project.blocks.length === 0 ? <div className="canvas-empty">
          <div className="empty-symbol"><Braces size={30}/></div>
          <div className="empty-title">Canvas kosong</div>
          <p>Tambahkan block untuk mulai menyusun script MonetLoader.</p>
          <button className="quiet-action" onClick={() => setPage('blocks')}><Plus size={16}/> Tambah block</button>
        </div> : <div className="canvas-content">
          <div className="canvas-caption"><span>{project.name}</span><span>{project.blocks.length} BLOCK</span></div>
          <div className="canvas-list">
            {project.blocks.map((b, i) => {
              const meta = catalog.find(x => x.type === b.type) || catalog[0]
              const Icon = meta.icon
              return <div className="canvas-row" key={b.id}>
                <span className="row-index">{String(i + 1).padStart(2, '0')}</span>
                <button className="canvas-block" onClick={() => { setSelectedId(b.id); setEditorOpen(true) }}>
                  <span className={'block-icon ' + meta.color}><Icon size={17}/></span>
                  <span className="block-text"><strong>{b.title}</strong><small>{b.detail}</small></span>
                  <Settings2 size={15}/>
                </button>
              </div>
            })}
          </div>
          <button className="add-inline" onClick={() => setPage('blocks')}><Plus size={15}/> Add block</button>
        </div>}
      </section>}

      {page === 'blocks' && <section className="blocks-page">
        <div className="blocks-search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari block..."/></div>
        <div className="block-list">
          {filtered.map(item => {
            const Icon = item.icon
            return <button className="block-option" key={item.type} onClick={() => addBlock(item.type)}>
              <span className={'block-icon ' + item.color}><Icon size={18}/></span>
              <span className="block-text"><strong>{item.title}</strong><small>{item.detail}</small></span>
              <Plus size={17} className="option-plus"/>
            </button>
          })}
        </div>
        {project.blocks.length > 0 && <div className="added-list">
          <div className="section-caption">ADDED TO CANVAS <span>{project.blocks.length}</span></div>
          {project.blocks.map((b, i) => <div className="added-row" key={b.id}>
            <span>{i + 1}. {b.title}</span>
            <button aria-label="Edit block" onClick={() => { setSelectedId(b.id); setEditorOpen(true) }}><Settings2 size={15}/></button>
            <button aria-label="Delete block" onClick={() => removeBlock(b.id)}><X size={15}/></button>
          </div>)}
        </div>}
      </section>}

      {page === 'test' && <section className="test-page">
        <div className="test-output" aria-live="polite">
          {testLines.map((line, i) => <div className="test-line" key={i}>{line}</div>)}
        </div>
        <form className="samp-input" onSubmit={e => { e.preventDefault(); submitTest() }}>
          <input value={testValue} onChange={e => setTestValue(e.target.value)} placeholder="Masukkan teks..." autoComplete="off"/>
          <button type="submit">Kirim</button>
        </form>
        <div className="test-foot">TEST INPUT · SIMULASI LOKAL</div>
      </section>}
    </main>

    {editorOpen && selected && <div className="editor-scrim" onClick={() => setEditorOpen(false)}>
      <section className="editor-sheet" onClick={e => e.stopPropagation()}>
        <div className="sheet-handle"/>
        <div className="sheet-title"><strong>Edit block</strong><button onClick={() => setEditorOpen(false)}><X size={18}/></button></div>
        <label>Nama block<input value={selected.title} onChange={e => updateBlock('title', e.target.value)}/></label>
        <label>Keterangan<input value={selected.detail} onChange={e => updateBlock('detail', e.target.value)}/></label>
        <label>Kode Lua<textarea rows="8" spellCheck="false" value={selected.code} onChange={e => updateBlock('code', e.target.value)}/></label>
        <button className="delete-action" onClick={() => removeBlock(selected.id)}><Trash2 size={15}/> Hapus block</button>
      </section>
    </div>}

    <div className="action-dock">
      {menuOpen && <div className="action-popover">
        <button onClick={exportLua}><FileCode2 size={16}/> Export .lua</button>
        <button onClick={copyCode}><Copy size={16}/> Copy Lua</button>
        <button onClick={exportJson}><Download size={16}/> Export project</button>
        <button onClick={() => importRef.current?.click()}><Upload size={16}/> Import project</button>
        <button onClick={() => { setProject(initialProject); setSelectedId(null); setMenuOpen(false); setToast('Canvas dibersihkan') }}><Trash2 size={16}/> Clear canvas</button>
      </div>}
      <input ref={importRef} type="file" accept=".json,application/json" hidden onChange={e => importJson(e.target.files?.[0])}/>
      <button className={'menu-trigger ' + (menuOpen ? 'opened' : '')} aria-label="Buka menu aksi" onClick={() => setMenuOpen(v => !v)}>{menuOpen ? <X size={21}/> : <MoreHorizontal size={22}/>}</button>
    </div>

    <nav className="bottom-nav">
      <button className={page === 'canvas' ? 'current' : ''} onClick={() => { setPage('canvas'); setMenuOpen(false) }}><Layers3 size={18}/><span>Canvas</span></button>
      <button className={page === 'blocks' ? 'current' : ''} onClick={() => { setPage('blocks'); setMenuOpen(false) }}><Braces size={18}/><span>Block</span></button>
      <button className={page === 'test' ? 'current' : ''} onClick={() => { setPage('test'); setMenuOpen(false) }}><Play size={18}/><span>Test</span></button>
    </nav>
    {toast && <div className="toast"><Check size={15}/>{toast}</div>}
  </div>
}
