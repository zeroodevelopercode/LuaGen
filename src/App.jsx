import { useEffect, useMemo, useState } from 'react'
import {
  Activity, Bell, ChevronDown, ChevronRight, CircleHelp, Command, Cpu,
  Database, FileText, Folder, HardDrive, LayoutDashboard, Menu, Plus,
  Power, Search, Server, Settings, ShieldCheck, Terminal, Wifi, X,
  ArrowUpRight, MoreHorizontal, RefreshCw, Gauge, Cloud, Check, LockKeyhole
} from 'lucide-react'

const initialServers = []
const nav = [
  { id: 'servers', label: 'VPS', icon: Server },
  { id: 'overview', label: 'Info VPS', icon: Activity }
]

function AddServer({ onClose, onAdd }) {
  const [form, setForm] = useState({ name: '', host: '', port: '22', username: 'root', auth: 'password', secret: '' })
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const submit = e => {
    e.preventDefault()
    onAdd({ name: form.name, host: form.host, port: form.port, username: form.username, auth: form.auth, id: Date.now(), status: 'Not connected', cpu: 0, ram: '—', disk: '—', region: 'Custom server', os: 'Unknown OS' })
  }
  return <section className="add-server-page">
    <div className="page-heading"><div><span className="eyebrow">NEW CONNECTION</span><h1>Add a server</h1><p>Save a server profile to your workspace.</p></div><button type="button" className="btn secondary" onClick={onClose}><X size={16}/> Cancel</button></div>
    <form className="add-server-form" onSubmit={submit}>
      <label>Server name<input required placeholder="e.g. Production VPS" value={form.name} onChange={e => update('name', e.target.value)}/></label>
      <div className="field-row"><label>IP address / Host<input required placeholder="203.0.113.10" value={form.host} onChange={e => update('host', e.target.value)}/></label><label className="port-field">Port<input required type="number" min="1" max="65535" value={form.port} onChange={e => update('port', e.target.value)}/></label></div>
      <label>SSH username<input required placeholder="root" value={form.username} onChange={e => update('username', e.target.value)}/></label>
      <label>Authentication method<select value={form.auth} onChange={e => update('auth', e.target.value)}><option value="password">SSH password</option><option value="key">SSH private key / secret</option></select></label>
      <label className="secret-field">{form.auth === 'password' ? 'SSH password' : 'SSH private key / secret'}<textarea required rows="4" autoComplete="off" placeholder={form.auth === 'password' ? 'Enter SSH password' : 'Paste SSH private key / secret'} value={form.secret} onChange={e => update('secret', e.target.value)}/></label>
      <div className="security-note"><LockKeyhole size={16}/><span>Input kredensial masih UI-only. Password/secret tidak disimpan atau dikirim sampai backend SSH aman tersedia. Jangan masukkan password asli dulu.</span></div>
      <div className="add-server-actions"><button className="btn primary" type="submit">Save server <ChevronRight size={16}/></button></div>
    </form>
  </section>
}

function PageHeader({ title, icon: Icon }) {
  const [shown, setShown] = useState(title)
  const [previous, setPrevious] = useState('')
  useEffect(() => {
    if (title === shown) return
    setPrevious(shown)
    setShown(title)
    const timer = window.setTimeout(() => setPrevious(''), 340)
    return () => window.clearTimeout(timer)
  }, [title, shown])
  return <header className="server-floating-header">
    <span className="server-header-icon"><Icon size={21} strokeWidth={2}/></span>
    <div className="server-header-title" aria-live="polite">
      {previous && <span key={previous + '-out'} className="header-title-out">{previous}</span>}
      <span key={shown + '-in'} className="header-title-in">{shown}</span>
    </div>
    <span className="server-header-right" aria-hidden="true"/>
  </header>
}

function Stat({ icon: Icon, label, value, sub, progress }) {
  return <div className="stat-card"><div className="stat-top"><span className="stat-icon"><Icon size={18}/></span><span className="stat-label">{label}</span><MoreHorizontal size={17} className="muted"/></div><div className="stat-value">{value}</div><div className="stat-sub">{sub}</div><div className="progress"><span style={{ width: progress + '%' }}/></div></div>
}

export default function App() {
  const [active, setActive] = useState('servers')
  const [servers, setServers] = useState(initialServers)
  const [selected, setSelected] = useState(1)
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [powerNotice, setPowerNotice] = useState(false)
  const current = servers.find(s => s.id === selected) || servers[0]
  const filtered = useMemo(() => servers.filter(s => s.name.toLowerCase().includes(search.toLowerCase()) || s.host.toLowerCase().includes(search.toLowerCase())), [servers, search])
  const addServer = server => { setServers(list => [...list, server]); setSelected(server.id); setActive('overview') }
  const headerMeta = {
    servers: { title: 'Server', icon: Server },
    add: { title: 'Add VPS', icon: Plus },
    overview: { title: 'Info VPS', icon: Activity },
    terminal: { title: 'Terminal', icon: Terminal },
    files: { title: 'File Manager', icon: Folder },
    monitoring: { title: 'Monitoring', icon: Activity },
    notifications: { title: 'Notifications', icon: Bell },
    settings: { title: 'Settings', icon: Settings },
    help: { title: 'Quick Start', icon: CircleHelp }
  }
  const currentHeader = headerMeta[active] || headerMeta.servers
  const changeMainPage = next => setActive(next)
  const isEmpty = servers.length === 0

  return <div className="app-shell">
    <main className="main-area">
      <PageHeader title={currentHeader.title} icon={currentHeader.icon}/>
      <div className="page-content">
        {active === 'overview' && <>
          <div className="page-heading"><div><span className="eyebrow">SERVER DETAILS</span><h1>{current?.name || 'Info VPS'}</h1><p>{current ? `${current.host} · SSH port ${current.port || '22'}` : 'Pilih server dari daftar VPS.'}</p></div><button className="btn secondary" onClick={() => setActive('servers')}><Server size={16}/> Daftar VPS</button></div>
          {current ? <><div className="server-info-summary"><div><span>Status koneksi</span><strong className="status-pill neutral"><i/>{current.status}</strong></div><div><span>SSH username</span><strong>{current.username || 'root'}</strong></div><div><span>Alamat server</span><strong>{current.host}:{current.port || '22'}</strong></div><div><span>Sistem operasi</span><strong>{current.os || 'Belum terdeteksi'}</strong></div></div>
          <div className="section-head"><div><h2>Resource server</h2><p>Data live muncul setelah koneksi SSH tersedia.</p></div></div>
          <div className="stats-grid"><Stat icon={Cpu} label="CPU usage" value="—" sub="Menunggu koneksi" progress={0}/><Stat icon={Database} label="Memory" value="—" sub="Menunggu koneksi" progress={0}/><Stat icon={HardDrive} label="Storage" value="—" sub="Menunggu koneksi" progress={0}/><Stat icon={Wifi} label="Network" value="—" sub="Belum ada sesi aktif" progress={0}/></div>
          <section className="panel selected-detail"><div className="panel-heading"><div><h2>Server tools</h2><p>Kelola server yang sedang dipilih.</p></div></div><div className="detail-actions"><button className="btn secondary" onClick={() => setActive('terminal')}><Terminal size={16}/> Terminal</button><button className="btn secondary" onClick={() => setActive('files')}><Folder size={16}/> File manager</button><button className="btn secondary" onClick={() => setActive('monitoring')}><Gauge size={16}/> Monitoring</button></div><p className="notice-line"><ShieldCheck size={16}/> Backend SSH belum terhubung. Informasi server masih berupa profil lokal.</p></section></> : <Empty onAdd={() => setActive('add')}/>}
        </>}        {active === 'add' && <AddServer onClose={() => setActive('servers')} onAdd={addServer}/>}
        {active === 'servers' && <>
          <div className="page-heading"><div><span className="eyebrow">INFRASTRUCTURE</span><h1>VPS servers</h1><p>Pilih server dari daftar untuk melihat informasinya.</p></div><button className="btn primary" onClick={() => setActive('add')}><Plus size={17}/> Add VPS</button></div>
          <div className="server-toolbar"><div className="filter-search"><Search size={16}/><input placeholder="Cari server..." value={search} onChange={e => setSearch(e.target.value)}/></div><span>{filtered.length} / {servers.length}</span></div>
          <div className="server-list-layout"><aside className="server-list-sidebar"><div className="server-list-label">SERVER LIST</div>{filtered.map(s => <button key={s.id} className={selected === s.id ? 'server-list-item selected' : 'server-list-item'} onClick={() => {setSelected(s.id);setActive('overview')}}><span className="server-card-icon"><Server size={19}/></span><span className="server-list-copy"><strong>{s.name}</strong><small>{s.host}</small><small className="server-list-status">{s.status}</small></span><ChevronRight size={17}/></button>)}{!filtered.length && <div className="server-list-empty">Belum ada server.</div>}</aside><section className="server-list-placeholder"><Server size={27}/><strong>Pilih server VPS</strong><span>Pilih salah satu server di sebelah kiri untuk membuka Info VPS.</span></section></div>
        </>}        {active === 'terminal' && <><div className="page-heading"><div><span className="eyebrow">SERVER TOOLS</span><h1>Terminal</h1><p>A clean SSH terminal workspace.</p></div><button className="btn secondary" onClick={() => setActive('servers')}><Server size={16}/> Choose server</button></div><div className="terminal-window"><div className="terminal-title"><div className="traffic"><i/><i/><i/></div><span>{current?.name || 'No server selected'} · SSH terminal</span><span className="terminal-state">NOT CONNECTED</span></div><div className="terminal-body"><div className="terminal-welcome">VPS Placer Terminal <span>v0.1.0</span></div><p>Secure session will appear here after SSH backend connection is configured.</p><div className="terminal-prompt"><span>vps-placer</span><b>~</b><i>$</i><span className="cursor"/></div></div></div></>}
        {active === 'files' && <ToolPlaceholder icon={Folder} title="File manager" text="Browse, upload, download, and organize files on your VPS." detail="Remote file access will be available after the secure SSH service is implemented."/>}
        {active === 'monitoring' && <ToolPlaceholder icon={Activity} title="Monitoring" text="Keep an eye on CPU, memory, disk, and network activity." detail="Live metrics are waiting for an authenticated server connection."/>}
        {active === 'notifications' && <ToolPlaceholder icon={Bell} title="Notifications" text="Important server events, connection changes, and alerts." detail="You are all caught up. No notifications yet."/>}
        {active === 'settings' && <ToolPlaceholder icon={Settings} title="Settings" text="Manage your workspace and application preferences." detail="Workspace settings will be added in the next iteration."/>}
        {active === 'help' && <ToolPlaceholder icon={CircleHelp} title="Quick start" text="Your VPS management workspace." detail="Add a server profile first. Secure SSH verification, terminal, file operations, and monitoring will follow."/>}
      </div>
    </main>
    <nav className="bottom-bubble-nav" aria-label="Navigasi utama">
      <button aria-label="VPS" title="VPS" className={active === "servers" ? "bubble-nav-item active" : "bubble-nav-item"} onClick={() => changeMainPage("servers")}><Server size={21} strokeWidth={2.1}/></button>
      <button aria-label="Tambah server" title="Tambah server" className={active === "add" ? "bubble-nav-item bubble-add-item active" : "bubble-nav-item bubble-add-item"} onClick={() => setActive("add")}><Plus size={23} strokeWidth={2.1}/></button>
      <button aria-label="Info VPS" title="Info VPS" className={active === "overview" ? "bubble-nav-item active" : "bubble-nav-item"} onClick={() => changeMainPage("overview")}><Activity size={21} strokeWidth={2.1}/></button>
    </nav>
    {powerNotice && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setPowerNotice(false)}><div className="power-notice-modal"><span className="power-notice-icon"><Power size={22}/></span><h2>Power control belum tersedia</h2><p>Tombol ini sudah disiapkan, tetapi backend SSH/API aman belum tersedia untuk menjalankan shutdown. VPS tidak dimatikan dari preview ini.</p><button className="btn primary" onClick={() => setPowerNotice(false)}>Mengerti</button></div></div>}
  </div>
}

function Empty({ onAdd }) { return <div className="empty-state"><div className="empty-icon"><Cloud size={22}/></div><strong>No server profiles</strong><span>Add your first VPS to get started.</span><button className="btn secondary" onClick={onAdd}><Plus size={15}/> Add server</button></div> }
function ToolPlaceholder({ icon: Icon, title, text, detail }) { return <div className="tool-placeholder"><div className="tool-icon"><Icon size={25}/></div><span className="eyebrow">VPS PLACER TOOLS</span><h1>{title}</h1><p>{text}</p><div className="placeholder-note"><ShieldCheck size={18}/><span>{detail}</span></div></div> }
