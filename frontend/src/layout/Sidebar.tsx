import { Fragment } from 'react'
import { X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useSystemHealth } from '../hooks/useSystemHealth'
import { NAV_ITEMS } from '../config/navigation'
import './Sidebar.css'

interface SidebarProps {
  open: boolean
  onNavigate: () => void
}

export default function Sidebar({ open, onNavigate }: SidebarProps) {
  const { activeView, setActiveView, watchlistIds } = useApp()
  const { data: health, isPending, isError, refetch } = useSystemHealth()
  const connected = !isError && health?.database === 'connected'

  return (
    <aside className={open ? 'sidebar sidebar--open' : 'sidebar'} id="navigation">
      <div className="sidebar-brand">
        <span className="brand-mark"><img src="/x-scout-logo.jpg" alt="" /></span>
        X-SCOUT <span className="brand-ai">AI</span>
        <button className="sidebar-close icon-btn" aria-label="Fermer le menu" onClick={onNavigate}><X size={20} /></button>
      </div>
      <nav className="sidebar-nav" aria-label="Navigation principale">
        {NAV_ITEMS.map(({ id, title, icon: Icon, group }) => (
          <Fragment key={id}>
            {group && <div className="nav-section">{group}</div>}
            <button className="nav-item" aria-current={activeView === id ? 'page' : undefined}
              onClick={() => { setActiveView(id); onNavigate() }}>
              <Icon size={18} /> {title}
              {id === 'watchlist' && <span className="nav-badge">{watchlistIds.length}</span>}
            </button>
          </Fragment>
        ))}
      </nav>
      <button className="sidebar-health" onClick={() => void refetch()} title="Vérifier la connexion à la base">
        <i className={connected ? 'online' : ''} />
        {isPending ? 'Connexion…' : connected ? 'Base connectée' : 'Base indisponible'}
      </button>
    </aside>
  )
}
