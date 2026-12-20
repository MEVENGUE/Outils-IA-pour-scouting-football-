import { ChevronRight, Menu, Search, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { useApp } from '../context/AppContext'
import { NAV_ITEMS } from '../config/navigation'
import './TopBar.css'

interface TopBarProps {
  onMenuClick: () => void
  onCopilotClick: () => void
}

export default function TopBar({ onMenuClick, onCopilotClick }: TopBarProps) {
  const { activeView, setActiveView } = useApp()

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault()
        document.getElementById('quick-search')?.click()
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])

  return (
    <header className="topbar">
      <button className="icon-btn menu-toggle" aria-label="Ouvrir le menu" onClick={onMenuClick}><Menu size={20} /></button>
      <span className="brand-mark mobile-logo"><img src="/x-scout-logo.jpg" alt="X-SCOUT" /></span>
      <div className="crumb"><span>Espace de recrutement</span><ChevronRight size={14} />{NAV_ITEMS.find(n => n.id === activeView)?.title}</div>
      <button id="quick-search" className="quick-search" aria-label="Rechercher un joueur" onClick={() => {
        if (activeView === 'search') document.getElementById('player-search')?.focus()
        else {
          document.body.dataset.focusSearch = 'true'
          setActiveView('search')
        }
      }}><Search size={16} /><span>Rechercher</span><kbd>Ctrl K</kbd></button>
      <button className="btn copilot-toggle" onClick={onCopilotClick}><Sparkles size={16} /> Copilote</button>
    </header>
  )
}
