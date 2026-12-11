import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, Braces, Check, ChevronDown, ChevronRight, Code2, Copy,
  Download, FileCode2, FolderOpen, GripVertical, Layers3, Menu,
  MoreHorizontal, Play, Plus, Search, Settings2, Sparkles, Trash2,
  Upload, X, Zap
} from 'lucide-react'

const starterBlocks = [
  { id: 'b1', type: 'event', title: 'On script start', detail: 'Saat script dijalankan', code: '-- Script started' },
  { id: 'b2', type: 'notify', title: 'Show notification', detail: 'LuaForge siap digunakan', code: '-- TODO: gunakan API notifikasi MonetLoader yang terverifikasi' },
  { id: 'b3', type: 'command', title: 'Register command', detail: '/hello', code: '-- TODO: daftarkan command /hello dengan API MonetLoader yang sesuai' }
]

const blockCatalog = [
  { type: 'event', title: 'Event', description: 'Pemicu saat script berjalan', icon: Activity, color: 'violet' },
  { type: 'function', title: 'Function', description: 'Kelompokkan aksi reusable', icon: Braces, color: 'blue' },
  { type: 'command', title: 'Command', description: 'Daftarkan command chat', icon: Zap, color: 'orange' },
  { type: 'input', title: 'Input', description: 'Ambil nilai konfigurasi', icon: Settings2, color: 'green' },
  { type: 'condition', title: 'Condition', description: 'Percabangan if / else', icon: Layers3, color: 'pink' },
  { type: 'notify', title: 'Notification', description: 'Tampilkan notifikasi', icon: Sparkles, color: 'cyan' },
  { type: 'http', title: 'HTTP request', description: 'Request ke endpoint tepercaya', icon: Activity, color: 'blue' },
  { type: 'run', title: 'Run code', description: 'Jalankan potongan Lua', icon: Play, color: 'orange' }
]

const defaults = {
  event: { title: 'On script start', detail: 'Saat script dijalankan', code: '-- Script started' },
  function: { title: 'Create function', detail: 'myFunction()', code: 'local function myFunction()\n  -- Add logic here\nend' },
  command: { title: 'Register command', detail: '/mycommand', code: '-- TODO: register /mycommand using a verified MonetLoader API' },
  input: { title: 'Input value', detail: 'username · text', code: 'local username = "Player"' },
  condition: { title: 'If condition', detail: 'isReady == true', code: 'if isReady then\n  -- Add logic here\nend' },
  notify: { title: 'Show notification', detail: 'Hello from LuaForge', code: '-- TODO: call a verified notification API' },
  http: { title: 'HTTP request', detail: 'GET · https://example.com', code: '-- TODO: configure a trusted endpoint and verified HTTP API' },
  run: { title: 'Run Lua code', detail: 'print("Hello")', code: 'print("Hello from LuaForge")' }
}

const starterProject = { name: 'My first script', blocks: starterBlocks }

function makeLua(blocks) {
  const body = blocks.map((block) => {
    const label = block.title.replace(/[\r\n]+/g, ' ')
    return `\n-- ${label}\n${block.code || '-- Configure this block'}`
  }).join('\n')
  return `-- Generated with LuaForge\n-- Verify MonetLoader API names against your installed version.\n${body}\n`
}

export default function App() {
  const [project, setProject] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('luaforge-project'))
      return saved?.blocks ? saved : starterProject
    } catch { return starterProject }
  })
  const [selectedId, setSelectedId] = useState(project.blocks[0]?.id ?? null)
  const [activeTab, setActiveTab] = useState('workspace')
  const [search, setSearch] = useState('')
  const [mobilePanel, setMobilePanel] = useState('blocks')
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState('')
  const importRef = useRef(null)
  const selected = project.blocks.find((block) => block.id === selectedId)
  const lua = useMemo(() => makeLua(project.blocks), [project.blocks])
  const visibleBlocks = blockCatalog.filter((block) => `${block.title} ${block.description}`.toLowerCase().includes(search.toLowerCase()))

  useEffect(() => {
    localStorage.setItem('luaforge-project', JSON.stringify(project))
  }, [project])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 2200)
    return () => clearTimeout(timer)
  }, [toast])

  function addBlock(type, atEnd = true) {
    const base = defaults[type]
    const block = { id: crypto.randomUUID(), type, ...base }
    setProject((current) => {
      const blocks = [...current.blocks]
      if (atEnd) blocks.push(block)
      else blocks.unshift(block)
      return { ...current, blocks }
    })
    setSelectedId(block.id)
    setActiveTab('workspace')
    setToast(`${base.title} ditambahkan`)
  }

  function updateSelected(field, value) {
    setProject((current) => ({
      ...current,
      blocks: current.blocks.map((block) => block.id === selectedId ? { ...block, [field]: value } : block)
    }))
  }

  function removeBlock(id) {
    setProject((current) => ({ ...current, blocks: current.blocks.filter((block) => block.id !== id) }))
    if (selectedId === id) setSelectedId(null)
    setToast('Block dihapus')
  }

  function moveBlock(fromId, toId) {
    if (!fromId || !toId || fromId === toId) return
    setProject((current) => {
      const blocks = [...current.blocks]
      const from = blocks.findIndex((block) => block.id === fromId)
      const to = blocks.findIndex((block) => block.id === toId)
      if (from < 0 || to < 0) return current
      const [moved] = blocks.splice(from, 1)
      blocks.splice(to, 0, moved)
      return { ...current, blocks }
    })
  }

  function download(name, content, type) {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = name
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function exportLua() {
    const filename = (project.name || 'luaforge-script').toLowerCase().replace(/[^a-z0-9-_]+/g, '-')
    download(`${filename}.lua`, lua, 'text/plain;charset=utf-8')
    setToast('File Lua berhasil diekspor')
  }

  function exportProject() {
    download(`${project.name || 'luaforge-project'}.json`, JSON.stringify(project, null, 2), 'application/json')
    setToast('Project JSON diekspor')
  }

  function importProject(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result))
        if (!parsed || !Array.isArray(parsed.blocks)) throw new Error('Format project tidak valid')
        setProject({ name: parsed.name || 'Imported project', blocks: parsed.blocks })
        setSelectedId(parsed.blocks[0]?.id ?? null)
        setToast('Project berhasil diimpor')
      } catch { setToast('File JSON tidak valid') }
    }
    reader.readAsText(file)
  }

  async function copyLua() {
    try {
      await navigator.clipboard.writeText(lua)
      setToast('Kode Lua disalin')
    } catch { setToast('Clipboard tidak tersedia di browser ini') }
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <header className="topbar glass">
        <div className="brand">
          <div className="brand-mark"><Braces size={21} strokeWidth={2.4} /></div>
          <div><strong>LuaForge</strong><span>VISUAL SCRIPT BUILDER</span></div>
        </div>
        <div className="project-name">
          <span className="live-dot" />
          <input aria-label="Nama project" value={project.name} onChange={(e) => setProject((p) => ({ ...p, name: e.target.value }))} />
          <ChevronDown size={15} />
        </div>
        <div className="top-actions">
          <span className="saved-label"><Check size={14} /> Autosaved</span>
          <button className="icon-button" title="Import project" onClick={() => importRef.current?.click()}><Upload size={17} /></button>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(e) => importProject(e.target.files?.[0])} />
          <button className="secondary-button" onClick={exportProject}><Download size={16} /> <span>Export project</span></button>
          <button className="primary-button" onClick={exportLua}><FileCode2 size={16} /> Export .lua</button>
        </div>
      </header>

      <main className="main-layout">
        <aside className={`left-panel glass ${mobilePanel === 'blocks' ? 'mobile-visible' : ''}`}>
          <div className="panel-heading"><div><span className="eyebrow">BUILD</span><h2>Block library</h2></div><span className="count-pill">{blockCatalog.length}</span></div>
          <div className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search blocks..." /></div>
          <div className="category-label">ALL BLOCKS <span>DRAG OR TAP</span></div>
          <div className="block-library">
            {visibleBlocks.map((block) => {
              const Icon = block.icon
              return <button key={block.type} className="library-item" draggable onDragStart={(e) => e.dataTransfer.setData('block-type', block.type)} onClick={() => addBlock(block.type)}>
                <span className={`block-icon ${block.color}`}><Icon size={17} /></span>
                <span className="library-copy"><strong>{block.title}</strong><small>{block.description}</small></span>
                <Plus size={16} className="add-symbol" />
              </button>
            })}
            {visibleBlocks.length === 0 && <div className="empty-search">No blocks found.</div>}
          </div>
          <div className="library-tip"><Sparkles size={16} /><span><strong>Quick tip</strong>Tap a block to add it to your workspace. Reorder blocks by dragging.</span></div>
          <div className="panel-foot"><span className="status-dot" /> LuaForge Builder <span>v0.1.0</span></div>
        </aside>

        <section className="workspace-panel glass">
          <div className="workspace-head">
            <div><span className="eyebrow">WORKSPACE</span><h1>Script canvas <span className="count-pill">{project.blocks.length} blocks</span></h1></div>
            <div className="workspace-tools">
              <div className="view-switch"><button className={activeTab === 'workspace' ? 'active' : ''} onClick={() => setActiveTab('workspace')}><Layers3 size={15} /> Blocks</button><button className={activeTab === 'code' ? 'active' : ''} onClick={() => setActiveTab('code')}><Code2 size={15} /> Code</button></div>
              <button className="icon-button" title="More actions" onClick={() => setMenuOpen(!menuOpen)}><MoreHorizontal size={18} /></button>
              {menuOpen && <div className="action-menu"><button onClick={() => { setProject((p) => ({ ...p, blocks: [] })); setSelectedId(null); setMenuOpen(false) }}><Trash2 size={15} /> Clear canvas</button><button onClick={() => { setProject(starterProject); setSelectedId('b1'); setMenuOpen(false) }}><Sparkles size={15} /> Reset starter</button></div>}
            </div>
          </div>
          {activeTab === 'workspace' ? (
            <div className="canvas-scroll" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const type = e.dataTransfer.getData('block-type'); if (type) addBlock(type); }}>
              <div className="flow-line" />
              {project.blocks.length === 0 ? <div className="empty-canvas"><div className="empty-icon"><Layers3 size={26} /></div><h3>Your canvas is empty</h3><p>Add blocks from the library to start building your Lua script.</p><button className="primary-button" onClick={() => addBlock('event')}><Plus size={16} /> Add first block</button></div> :
                <div className="block-stack">
                  {project.blocks.map((block, index) => {
                    const meta = blockCatalog.find((item) => item.type === block.type) || blockCatalog[0]
                    const Icon = meta.icon
                    return <div className="block-row" key={block.id} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); moveBlock(e.dataTransfer.getData('move-id'), block.id); const type = e.dataTransfer.getData('block-type'); if (type) addBlock(type, false) }}>
                      <span className="step-number">{String(index + 1).padStart(2, '0')}</span>
                      <button draggable onDragStart={(e) => e.dataTransfer.setData('move-id', block.id)} className={`script-block ${selectedId === block.id ? 'selected' : ''}`} onClick={() => setSelectedId(block.id)}>
                        <span className={`block-icon ${meta.color}`}><Icon size={18} /></span>
                        <span className="script-block-copy"><strong>{block.title}</strong><small>{block.detail}</small></span>
                        <GripVertical size={17} className="grip" />
                      </button>
                      <button className="remove-block" title="Remove block" onClick={() => removeBlock(block.id)}><X size={15} /></button>
                    </div>
                  })}
                  <button className="add-step" onClick={() => addBlock('run')}><Plus size={16} /> Add next step</button>
                </div>
              }
              <div className="canvas-hint"><span className="hint-key">TIP</span> Select a block to edit its settings in the inspector.</div>
            </div>
          ) : (
            <div className="code-view"><div className="code-toolbar"><span><span className="code-dot" /> generated-script.lua</span><button className="text-button" onClick={copyLua}><Copy size={14} /> Copy code</button></div><pre><code>{lua}</code></pre></div>
          )}
          <div className="workspace-bottom"><span><span className="status-dot" /> All changes saved locally</span><span>{project.blocks.length} blocks <i /> Lua output ready</span></div>
        </section>

        <aside className={`right-panel glass ${mobilePanel === 'settings' ? 'mobile-visible' : ''}`}>
          <div className="panel-heading"><div><span className="eyebrow">CONFIGURATION</span><h2>Inspector</h2></div><Settings2 size={18} className="muted-icon" /></div>
          {selected ? <div className="inspector-content">
            <div className="selected-type"><span className="selected-type-icon"><Settings2 size={16} /></span><span><small>SELECTED BLOCK</small><strong>{selected.type}</strong></span><span className="type-tag">#{project.blocks.findIndex((b) => b.id === selectedId) + 1}</span></div>
            <label className="field-label">Block title<input value={selected.title} onChange={(e) => updateSelected('title', e.target.value)} /></label>
            <label className="field-label">Description<input value={selected.detail} onChange={(e) => updateSelected('detail', e.target.value)} /></label>
            <label className="field-label">Lua code<textarea spellCheck="false" rows={8} value={selected.code} onChange={(e) => updateSelected('code', e.target.value)} /></label>
            <div className="field-note"><Activity size={15} /><span>Generated code is a scaffold. Confirm API names and parameters against your installed MonetLoader version.</span></div>
            <button className="danger-button" onClick={() => removeBlock(selected.id)}><Trash2 size={15} /> Delete this block</button>
          </div> : <div className="inspector-empty"><div className="empty-icon"><Settings2 size={24} /></div><strong>No block selected</strong><p>Select a block on the canvas to edit its title, description, and Lua code.</p></div>}
          <div className="inspector-footer"><div className="footer-orb"><Sparkles size={16} /></div><span><strong>Made for creators</strong><small>Build visually. Export simply.</small></span></div>
        </aside>
      </main>

      <nav className="mobile-tabs glass"><button className={mobilePanel === 'blocks' ? 'active' : ''} onClick={() => setMobilePanel('blocks')}><Plus size={18} />Blocks</button><button className="active-center" onClick={() => setMobilePanel('canvas')}><Layers3 size={18} />Canvas</button><button className={mobilePanel === 'settings' ? 'active' : ''} onClick={() => setMobilePanel('settings')}><Settings2 size={18} />Inspector</button></nav>
      {toast && <div className="toast"><Check size={16} />{toast}</div>}
    </div>
  )
}