import { useMemo, useState } from 'react'
import {
  Activity, Bell, ChevronDown, ChevronRight, CircleHelp, Command, Cpu,
  Database, FileText, Folder, HardDrive, LayoutDashboard, Menu, Plus,
  Power, Search, Server, Settings, ShieldCheck, Terminal, Wifi, X,
  ArrowUpRight, MoreHorizontal, RefreshCw, Gauge, Cloud, Check, LockKeyhole
} from 'lucide-react'

const initialServers = [
  { id: 1, name: 'Production VPS', host: '103.•••.•••.21', region: 'Singapore', os: 'Ubuntu 24.04', status: 'Offline', cpu: 0, ram: '—', disk: '—' }
]
const nav = [
  { id: 'servers', label: 'VPS', icon: Server },
  { id: 'overview', label: 'Info VPS', icon: Activity }
]

function AddServer({ onClose, onAdd }) {
  const [form, setForm] = useState({ name: '', host: '', port: '22', username: 'root', auth: 'password' })
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const submit = e => {
    e.preventDefault()
    onAdd({ ...form, id: Date.now(), status: 'Not connected', cpu: 0, ram: '—', disk: '—', region: 'Custom server', os: 'Unknown OS' })
  }
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <form className="modal" onSubmit={submit}>
      <div className="modal-head"><div><span className="eyebrow">NEW CONNECTION</span><h2>Add a server</h2><p>Save a server profile to your workspace.</p></div><button type="button" className="icon-btn" onClick={onClose}><X size={19}/></button></div>
      <label>Server name<input required placeholder="e.g. Production VPS" value={form.name} onChange={e => update('name', e.target.value)}/></label>
      <div className="field-row"><label>IP address / Host<input required placeholder="203.0.113.10" value={form.host} onChange={e => update('host', e.target.value)}/></label><label className="port-field">Port<input required type="number" min="1" max="65535" value={form.port} onChange={e => update('port', e.target.value)}/></label></div>
      <label>SSH username<input required placeholder="root" value={form.username} onChange={e => update('username', e.target.value)}/></label>
      <label>Preferred authentication<select value={form.auth} onChange={e => update('auth', e.target.value)}><option value="password">Password</option><option value="key">SSH private key</option></select></label>
      <div className="security-note"><LockKeyhole size={16}/><span>Credentials are intentionally not collected in this preview. The secure SSH backend must be ready before passwords or private keys can be entered.</span></div>
      <div className="modal-actions"><button type="button" className="btn secondary" onClick={onClose}>Cancel</button><button className="btn primary" type="submit">Save server <ChevronRight size={16}/></button></div>
    </form>
  </div>
}

function Stat({ icon: Icon, label, value, sub, progress }) {
  return <div className="stat-card"><div className="stat-top"><span className="stat-icon"><Icon size={18}/></span><span className="stat-label">{label}</span><MoreHorizontal size={17} className="muted"/></div><div className="stat-value">{value}</div><div className="stat-sub">{sub}</div><div className="progress"><span style={{ width: progress + '%' }}/></div></div>
}

export default function App() {
  const [active, setActive] = useState('overview')
  const [servers, setServers] = useState(initialServers)
  const [selected, setSelected] = useState(1)
  const [showAdd, setShowAdd] = useState(false)
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [powerNotice, setPowerNotice] = useState(false)
  const [slideDirection, setSlideDirection] = useState('right')
  const [navTouchStart, setNavTouchStart] = useState(null)
  const current = servers.find(s => s.id === selected) || servers[0]
  const filtered = useMemo(() => servers.filter(s => s.name.toLowerCase().includes(search.toLowerCase()) || s.host.toLowerCase().includes(search.toLowerCase())), [servers, search])
  const addServer = server => { setServers(list => [...list, server]); setSelected(server.id); setShowAdd(false); setActive('servers') }
  const pageTitle = nav.find(n => n.id === active)?.label || 'Overview'
  const changeMainPage = (next, direction) => { setSlideDirection(direction); setActive(next) }
  const handleNavTouchStart = e => { e.stopPropagation(); setNavTouchStart(e.touches[0].clientX) }
  const handleNavTouchEnd = e => {
    e.stopPropagation()
    if (navTouchStart == null) return
    const dx = e.changedTouches[0].clientX - navTouchStart
    if (Math.abs(dx) > 24 && ['servers', 'overview'].includes(active)) {
      const next = dx < 0 ? 'overview' : 'servers'
      changeMainPage(next, dx < 0 ? 'left' : 'right')
    }
    setNavTouchStart(null)
  }
  const isEmpty = servers.length === 0

  return <div className="app-shell">
    <main className="main-area">
      <div className={`page-content page-enter-${slideDirection}`}>
        {active === 'overview' && <>
          <div className="page-heading"><div><span className="eyebrow">YOUR INFRASTRUCTURE</span><h1>Overview</h1><p>Everything you need to keep your servers in check.</p></div><button className="btn primary" onClick={() => setShowAdd(true)}><Plus size={17}/> Add server</button></div>
          <div className="welcome-strip"><div className="welcome-symbol"><Command size={21}/></div><div><strong>Your control room, simplified.</strong><span>Connect your first VPS to start managing your infrastructure from one place.</span></div><button onClick={() => setActive('servers')}>Explore servers <ArrowUpRight size={15}/></button></div>
          <div className="section-head"><div><h2>Resource overview</h2><p>Live metrics appear after a server connects.</p></div><button className="subtle-btn" onClick={() => setActive('monitoring')}><RefreshCw size={14}/> View metrics</button></div>
          <div className="stats-grid"><Stat icon={Cpu} label="CPU usage" value="—" sub="Waiting for connection" progress={0}/><Stat icon={Database} label="Memory" value="—" sub="Waiting for connection" progress={0}/><Stat icon={HardDrive} label="Storage" value="—" sub="Waiting for connection" progress={0}/><Stat icon={Wifi} label="Network" value="—" sub="No active session" progress={0}/></div>
          <div className="content-grid"><section className="panel server-panel"><div className="panel-heading"><div><h2>Your servers</h2><p>{servers.length} server profile{servers.length === 1 ? '' : 's'} in this workspace</p></div><button className="subtle-btn" onClick={() => setActive('servers')}>View all <ChevronRight size={15}/></button></div>{servers.length ? servers.slice(0,3).map(s => <button className="server-row" key={s.id} onClick={() => { setSelected(s.id); setActive('servers') }}><div className="server-icon"><Server size={18}/></div><div className="server-info"><strong>{s.name}</strong><span>{s.host} · {s.os}</span></div><span className="status-pill neutral"><i/>{s.status}</span><ChevronRight size={17} className="muted"/></button>) : <Empty onAdd={() => setShowAdd(true)}/>}</section><section className="panel activity-panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Latest workspace events</p></div><MoreHorizontal size={18} className="muted"/></div><div className="empty-activity"><div className="empty-icon"><Activity size={20}/></div><strong>Nothing happening yet</strong><span>Your server activity will show up here.</span></div></section></div>
        </>}
        {active === 'servers' && <><div className="server-floating-header"><div className="server-header-identity"><span className="server-header-icon"><Server size={19}/></span><div><strong>{current?.name || "VPS servers"}</strong><span>{current ? `${current.host}:${current.port || "22"}` : "No server selected"}</span></div></div><button className="server-power-btn" aria-label="Power off VPS" title="Power off VPS" onClick={() => setPowerNotice(true)}><Power size={19}/></button></div><div className="page-heading server-page-heading"><div><span className="eyebrow">INFRASTRUCTURE</span><h1>Servers</h1><p>Manage all your VPS connections in one place.</p></div><button className="btn primary" onClick={() => setShowAdd(true)}><Plus size={17}/> Add server</button></div><div className="server-toolbar"><div className="filter-search"><Search size={16}/><input placeholder="Filter servers..." value={search} onChange={e => setSearch(e.target.value)}/></div><span>{filtered.length} of {servers.length} servers</span></div><div className="server-list">{filtered.map(s => <button key={s.id} className={selected === s.id ? 'server-card selected' : 'server-card'} onClick={() => setSelected(s.id)}><div className="server-card-icon"><Server size={21}/></div><div className="server-card-main"><strong>{s.name}</strong><span>{s.username || 'root'}@{s.host}:{s.port || '22'}</span><small>{s.os} · {s.region}</small></div><span className="status-pill neutral"><i/>{s.status}</span><ChevronRight size={18}/></button>)}</div>{current && <div className="panel selected-detail"><div className="panel-heading"><div><span className="eyebrow">SELECTED SERVER</span><h2>{current.name}</h2><p>{current.host}:{current.port || '22'}</p></div><span className="status-pill neutral"><i/>{current.status}</span></div><div className="detail-actions"><button className="btn secondary" onClick={() => setActive('terminal')}><Terminal size={16}/> Open terminal</button><button className="btn secondary" onClick={() => setActive('files')}><Folder size={16}/> Browse files</button><button className="btn secondary" onClick={() => setActive('monitoring')}><Gauge size={16}/> Monitor</button></div><p className="notice-line"><ShieldCheck size={16}/> SSH verification and live controls are not connected in this UI foundation.</p></div>}</>}
        {active === 'terminal' && <><div className="page-heading"><div><span className="eyebrow">SERVER TOOLS</span><h1>Terminal</h1><p>A clean SSH terminal workspace.</p></div><button className="btn secondary" onClick={() => setActive('servers')}><Server size={16}/> Choose server</button></div><div className="terminal-window"><div className="terminal-title"><div className="traffic"><i/><i/><i/></div><span>{current?.name || 'No server selected'} · SSH terminal</span><span className="terminal-state">NOT CONNECTED</span></div><div className="terminal-body"><div className="terminal-welcome">VPS Placer Terminal <span>v0.1.0</span></div><p>Secure session will appear here after SSH backend connection is configured.</p><div className="terminal-prompt"><span>vps-placer</span><b>~</b><i>$</i><span className="cursor"/></div></div></div></>}
        {active === 'files' && <ToolPlaceholder icon={Folder} title="File manager" text="Browse, upload, download, and organize files on your VPS." detail="Remote file access will be available after the secure SSH service is implemented."/>}
        {active === 'monitoring' && <ToolPlaceholder icon={Activity} title="Monitoring" text="Keep an eye on CPU, memory, disk, and network activity." detail="Live metrics are waiting for an authenticated server connection."/>}
        {active === 'notifications' && <ToolPlaceholder icon={Bell} title="Notifications" text="Important server events, connection changes, and alerts." detail="You are all caught up. No notifications yet."/>}
        {active === 'settings' && <ToolPlaceholder icon={Settings} title="Settings" text="Manage your workspace and application preferences." detail="Workspace settings will be added in the next iteration."/>}
        {active === 'help' && <ToolPlaceholder icon={CircleHelp} title="Quick start" text="Your VPS management workspace." detail="Add a server profile first. Secure SSH verification, terminal, file operations, and monitoring will follow."/>}
      </div>
    </main>
    <nav className="bottom-bubble-nav" aria-label="Navigasi utama" style={{ '--active-index': active === 'servers' ? 0 : 2 }} onTouchStart={handleNavTouchStart} onTouchEnd={handleNavTouchEnd}>
      <span className="nav-active-indicator" aria-hidden="true"/>
      <button aria-label="VPS" title="VPS" className={active === "servers" ? "bubble-nav-item active" : "bubble-nav-item"} onClick={() => changeMainPage("servers", "right")}><Server size={21} strokeWidth={2.1}/></button>
      <button aria-label="Tambah server" title="Tambah server" className="bubble-nav-item bubble-add-item" onClick={() => setShowAdd(true)}><Plus size={23} strokeWidth={2.1}/></button>
      <button aria-label="Info VPS" title="Info VPS" className={active === "overview" ? "bubble-nav-item active" : "bubble-nav-item"} onClick={() => changeMainPage("overview", "left")}><Activity size={21} strokeWidth={2.1}/></button>
    </nav>
    {powerNotice && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setPowerNotice(false)}><div className="power-notice-modal"><span className="power-notice-icon"><Power size={22}/></span><h2>Power control belum tersedia</h2><p>Tombol ini sudah disiapkan, tetapi backend SSH/API aman belum tersedia untuk menjalankan shutdown. VPS tidak dimatikan dari preview ini.</p><button className="btn primary" onClick={() => setPowerNotice(false)}>Mengerti</button></div></div>}
    {showAdd && <AddServer onClose={() => setShowAdd(false)} onAdd={addServer}/>}
  </div>
}

function Empty({ onAdd }) { return <div className="empty-state"><div className="empty-icon"><Cloud size={22}/></div><strong>No server profiles</strong><span>Add your first VPS to get started.</span><button className="btn secondary" onClick={onAdd}><Plus size={15}/> Add server</button></div> }
function ToolPlaceholder({ icon: Icon, title, text, detail }) { return <div className="tool-placeholder"><div className="tool-icon"><Icon size={25}/></div><span className="eyebrow">VPS PLACER TOOLS</span><h1>{title}</h1><p>{text}</p><div className="placeholder-note"><ShieldCheck size={18}/><span>{detail}</span></div></div> }
