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
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'servers', label: 'Servers', icon: Server },
  { id: 'terminal', label: 'Terminal', icon: Terminal },
  { id: 'files', label: 'Files', icon: Folder },
  { id: 'monitoring', label: 'Monitoring', icon: Activity }
]

function AddServer({ onClose, onAdd }) {
  const [form, setForm] = useState({ name: '', host: '', port: '22', username: 'root', auth: 'password', secret: '' })
  const [showSecret, setShowSecret] = useState(false)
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
      <label>Authentication method<select value={form.auth} onChange={e => update('auth', e.target.value)}><option value="password">Password</option><option value="key">Private key</option></select></label>
      <label>{form.auth === 'key' ? 'Private key' : 'Password'}<div className="secret-wrap"><input required type={showSecret ? 'text' : 'password'} placeholder={form.auth === 'key' ? 'Paste private key' : 'Enter SSH password'} value={form.secret} onChange={e => update('secret', e.target.value)}/><button type="button" className="text-btn" onClick={() => setShowSecret(v => !v)}>{showSecret ? 'Hide' : 'Show'}</button></div></label>
      <div className="security-note"><LockKeyhole size={16}/><span>Connection is not activated yet. This first version only saves the interface profile locally. SSH credential handling will be added in the secured backend.</span></div>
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
  const current = servers.find(s => s.id === selected) || servers[0]
  const filtered = useMemo(() => servers.filter(s => s.name.toLowerCase().includes(search.toLowerCase()) || s.host.toLowerCase().includes(search.toLowerCase())), [servers, search])
  const addServer = server => { setServers(list => [...list, server]); setSelected(server.id); setShowAdd(false); setActive('servers') }
  const pageTitle = nav.find(n => n.id === active)?.label || 'Overview'
  const isEmpty = servers.length === 0

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Server size={19}/></div><span>vps<span className="brand-light">placer</span></span><span className="brand-version">BETA</span></div>
      <div className="workspace"><div className="workspace-avatar">Z</div><div className="workspace-copy"><strong>My workspace</strong><span>Personal plan</span></div><ChevronDown size={15}/></div>
      <div className="side-label">WORKSPACE</div>
      <nav className="side-nav">{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={active === item.id ? 'nav-item active' : 'nav-item'} onClick={() => { setActive(item.id); setMenuOpen(false) }}><Icon size={18}/><span>{item.label}</span>{item.id === 'servers' && <span className="nav-count">{servers.length}</span>}</button> })}</nav>
      <div className="side-label side-label-spaced">PREFERENCES</div>
      <button className="nav-item" onClick={() => setActive('notifications')}><Bell size={18}/><span>Notifications</span><span className="tiny-dot"/></button>
      <button className="nav-item" onClick={() => setActive('settings')}><Settings size={18}/><span>Settings</span></button>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Need a hand?</strong><span>Read the quick start guide.</span><button onClick={() => setActive('help')}>Open guide <ArrowUpRight size={13}/></button></div><div className="profile"><div className="profile-avatar">Z</div><div className="profile-copy"><strong>Zeroo Dev</strong><span>Local workspace</span></div><MoreHorizontal size={18}/></div></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="top-left"><button className="mobile-menu icon-btn" onClick={() => setMenuOpen(v => !v)}><Menu size={20}/></button><div className="breadcrumbs">Workspace <ChevronRight size={14}/><strong>{pageTitle}</strong></div></div><div className="top-actions"><div className="search-box"><Search size={16}/><input placeholder="Search anything..." value={search} onChange={e => setSearch(e.target.value)}/><kbd>⌘ K</kbd></div><button className="icon-btn notification-btn" onClick={() => setActive('notifications')}><Bell size={18}/><i/></button><div className="top-avatar">Z</div></div></header>
      {menuOpen && <div className="mobile-drawer">{nav.map(item => { const Icon = item.icon; return <button key={item.id} onClick={() => { setActive(item.id); setMenuOpen(false) }}><Icon size={18}/>{item.label}</button> })}</div>}
      <div className="page-content">
        {active === 'overview' && <>
          <div className="page-heading"><div><span className="eyebrow">YOUR INFRASTRUCTURE</span><h1>Overview</h1><p>Everything you need to keep your servers in check.</p></div><button className="btn primary" onClick={() => setShowAdd(true)}><Plus size={17}/> Add server</button></div>
          <div className="welcome-strip"><div className="welcome-symbol"><Command size={21}/></div><div><strong>Your control room, simplified.</strong><span>Connect your first VPS to start managing your infrastructure from one place.</span></div><button onClick={() => setActive('servers')}>Explore servers <ArrowUpRight size={15}/></button></div>
          <div className="section-head"><div><h2>Resource overview</h2><p>Live metrics appear after a server connects.</p></div><button className="subtle-btn" onClick={() => setActive('monitoring')}><RefreshCw size={14}/> View metrics</button></div>
          <div className="stats-grid"><Stat icon={Cpu} label="CPU usage" value="—" sub="Waiting for connection" progress={0}/><Stat icon={Database} label="Memory" value="—" sub="Waiting for connection" progress={0}/><Stat icon={HardDrive} label="Storage" value="—" sub="Waiting for connection" progress={0}/><Stat icon={Wifi} label="Network" value="—" sub="No active session" progress={0}/></div>
          <div className="content-grid"><section className="panel server-panel"><div className="panel-heading"><div><h2>Your servers</h2><p>{servers.length} server profile{servers.length === 1 ? '' : 's'} in this workspace</p></div><button className="subtle-btn" onClick={() => setActive('servers')}>View all <ChevronRight size={15}/></button></div>{servers.length ? servers.slice(0,3).map(s => <button className="server-row" key={s.id} onClick={() => { setSelected(s.id); setActive('servers') }}><div className="server-icon"><Server size={18}/></div><div className="server-info"><strong>{s.name}</strong><span>{s.host} · {s.os}</span></div><span className="status-pill neutral"><i/>{s.status}</span><ChevronRight size={17} className="muted"/></button>) : <Empty onAdd={() => setShowAdd(true)}/>}</section><section className="panel activity-panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Latest workspace events</p></div><MoreHorizontal size={18} className="muted"/></div><div className="empty-activity"><div className="empty-icon"><Activity size={20}/></div><strong>Nothing happening yet</strong><span>Your server activity will show up here.</span></div></section></div>
        </>}
        {active === 'servers' && <><div className="page-heading"><div><span className="eyebrow">INFRASTRUCTURE</span><h1>Servers</h1><p>Manage all your VPS connections in one place.</p></div><button className="btn primary" onClick={() => setShowAdd(true)}><Plus size={17}/> Add server</button></div><div className="server-toolbar"><div className="filter-search"><Search size={16}/><input placeholder="Filter servers..." value={search} onChange={e => setSearch(e.target.value)}/></div><span>{filtered.length} of {servers.length} servers</span></div><div className="server-list">{filtered.map(s => <button key={s.id} className={selected === s.id ? 'server-card selected' : 'server-card'} onClick={() => setSelected(s.id)}><div className="server-card-icon"><Server size={21}/></div><div className="server-card-main"><strong>{s.name}</strong><span>{s.username || 'root'}@{s.host}:{s.port || '22'}</span><small>{s.os} · {s.region}</small></div><span className="status-pill neutral"><i/>{s.status}</span><ChevronRight size={18}/></button>)}</div>{current && <div className="panel selected-detail"><div className="panel-heading"><div><span className="eyebrow">SELECTED SERVER</span><h2>{current.name}</h2><p>{current.host}:{current.port || '22'}</p></div><span className="status-pill neutral"><i/>{current.status}</span></div><div className="detail-actions"><button className="btn secondary" onClick={() => setActive('terminal')}><Terminal size={16}/> Open terminal</button><button className="btn secondary" onClick={() => setActive('files')}><Folder size={16}/> Browse files</button><button className="btn secondary" onClick={() => setActive('monitoring')}><Gauge size={16}/> Monitor</button></div><p className="notice-line"><ShieldCheck size={16}/> SSH verification and live controls are not connected in this UI foundation.</p></div>}</>}
        {active === 'terminal' && <><div className="page-heading"><div><span className="eyebrow">SERVER TOOLS</span><h1>Terminal</h1><p>A clean SSH terminal workspace.</p></div><button className="btn secondary" onClick={() => setActive('servers')}><Server size={16}/> Choose server</button></div><div className="terminal-window"><div className="terminal-title"><div className="traffic"><i/><i/><i/></div><span>{current?.name || 'No server selected'} · SSH terminal</span><span className="terminal-state">NOT CONNECTED</span></div><div className="terminal-body"><div className="terminal-welcome">VPS Placer Terminal <span>v0.1.0</span></div><p>Secure session will appear here after SSH backend connection is configured.</p><div className="terminal-prompt"><span>vps-placer</span><b>~</b><i>$</i><span className="cursor"/></div></div></div></>}
        {active === 'files' && <ToolPlaceholder icon={Folder} title="File manager" text="Browse, upload, download, and organize files on your VPS." detail="Remote file access will be available after the secure SSH service is implemented."/>}
        {active === 'monitoring' && <ToolPlaceholder icon={Activity} title="Monitoring" text="Keep an eye on CPU, memory, disk, and network activity." detail="Live metrics are waiting for an authenticated server connection."/>}
        {active === 'notifications' && <ToolPlaceholder icon={Bell} title="Notifications" text="Important server events, connection changes, and alerts." detail="You are all caught up. No notifications yet."/>}
        {active === 'settings' && <ToolPlaceholder icon={Settings} title="Settings" text="Manage your workspace and application preferences." detail="Workspace settings will be added in the next iteration."/>}
        {active === 'help' && <ToolPlaceholder icon={CircleHelp} title="Quick start" text="Your VPS management workspace." detail="Add a server profile first. Secure SSH verification, terminal, file operations, and monitoring will follow."/>}
      </div>
      <footer className="footer"><span>VPS Placer <b>·</b> v0.1.0</span><span>Built for a simpler server workflow</span></footer>
    </main>
    {showAdd && <AddServer onClose={() => setShowAdd(false)} onAdd={addServer}/>}
  </div>
}

function Empty({ onAdd }) { return <div className="empty-state"><div className="empty-icon"><Cloud size={22}/></div><strong>No server profiles</strong><span>Add your first VPS to get started.</span><button className="btn secondary" onClick={onAdd}><Plus size={15}/> Add server</button></div> }
function ToolPlaceholder({ icon: Icon, title, text, detail }) { return <div className="tool-placeholder"><div className="tool-icon"><Icon size={25}/></div><span className="eyebrow">VPS PLACER TOOLS</span><h1>{title}</h1><p>{text}</p><div className="placeholder-note"><ShieldCheck size={18}/><span>{detail}</span></div></div> }
