import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, GitCompareArrows, Globe2, Search, Star, X } from 'lucide-react'
import { fetchPlayers } from '../../api/players'
import { useApp } from '../../context/AppContext'
import type { Player } from '../../types/player'
import { formatDate, formatValue, matchesPlayer, parseValue } from '../../utils/profile'
import { getInitials } from '../../utils/storage'
import { fieldText, MISSING } from '../../utils/typography'
import Tactics from './Tactics'
import './SearchView.css'

function Kit({ player }: { player: Player }) {
  const kits: Record<string, [string, string, string]> = {
    Barcelona: ['#244bae', '#b73463', '#ffe4a0'],
    'Real Madrid': ['#f3f4fc', '#d2d7e8', '#302756'],
    Liverpool: ['#ca263c', '#a81f30', '#fff'],
    Millonarios: ['#145bca', '#0b46a4', '#fff'],
    'Crystal Palace': ['#2849b8', '#dd3344', '#fff'],
  }
  const [base, stripe, ink] = kits[player.current_club ?? ''] ?? ['#34726b', '#255850', '#ecfff6']
  return (
    <svg viewBox="0 0 48 48" height="42" width="42" aria-hidden="true">
      <path d="M17 4q7 6 14 0l8 3 8 11-8 5-4-5 1 25H12l1-25-4 5-8-5L9 7z" fill={base}/>
      <path d="M12 6l6-2v39h-6l1-25-4 5-2-2 5-7zm24 0-6-2v39h6l-1-25 4 5 2-2-5-7z" fill={stripe}/>
      <path d="M17 4q7 12 14 0M2 17l8 5m28 0 8-5M12 41h24" stroke={ink} opacity=".68" strokeWidth="1.5" />
      <text x="24" y="29" textAnchor="middle" fill={ink} fontSize="11" fontWeight="700">{getInitials(player.name)}</text>
    </svg>
  )
}

function PlayerRow({ player, max }: { player: Player; max: number }) {
  const { openPlayer, comparePlayer, watchlistIds, toggleWatchlist } = useApp()
  const followed = player.id !== undefined && watchlistIds.includes(player.id)
  const amount = parseValue(player.market_value)
  return (
    <li className="sc-row">
      <button className="sc-identity" onClick={() => openPlayer(player)}>
        <Kit player={player} />
        <span>{player.name}<small>{player.current_club ?? 'Club inconnu'}</small></span>
      </button>
      <span className="sc-club">{fieldText(player.current_club)}</span>
      <span className="sc-value">
        {formatValue(player.market_value)}
        {amount !== null && max > 0 && <span className="sc-meter"><i style={{width: amount / max * 100 + '%'}} /></span>}
      </span>
      <span className="sc-date">{formatDate(player.updated_at ?? player.created_at)}</span>
      <div className="sc-actions">
        <button className="icon-btn" title={followed ? 'Retirer du suivi' : 'Suivre'}
          aria-label={`${followed ? 'Ne plus suivre' : 'Suivre'} ${player.name}`}
          aria-pressed={followed} disabled={!player.id} onClick={() => player.id && toggleWatchlist(player.id)}>
          <Star size={17} fill={followed ? 'currentColor' : 'none'} />
        </button>
        <button className="icon-btn" title="Comparer" aria-label={'Comparer ' + player.name} onClick={() => comparePlayer(player)}>
          <GitCompareArrows size={17}/>
        </button>
        <button className="icon-btn sc-open" title="Voir la fiche" aria-label={'Voir la fiche de ' + player.name} onClick={() => openPlayer(player)}>
          <ChevronRight size={17} />
        </button>
      </div>
    </li>
  )
}

const defaults = { query: '', club: '', sort: 'value' }

export default function SearchView() {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['players'], queryFn: () => fetchPlayers() })
  const { watchlistIds, openPlayer, searchPlayer, loading, cancelSearch, error } = useApp()
  const [filters, setFilters] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('xscout-filters') ?? '{}')
      return typeof saved?.query === 'string' && typeof saved.club === 'string' && typeof saved.sort === 'string'
        ? saved as typeof defaults : defaults
    } catch { return defaults }
  })
  const [hint, setHint] = useState(false)
  const [limit, setLimit] = useState(25)
  function change(patch: Partial<typeof defaults>) {
    setHint(false)
    if (error || loading) cancelSearch()
    const next = { ...filters, ...patch }
    setLimit(25)
    setFilters(next)
    try { sessionStorage.setItem('xscout-filters', JSON.stringify(next)) } catch { /* Session privée. */ }
  }

  useEffect(() => {
    if (document.body.dataset.focusSearch) {
      delete document.body.dataset.focusSearch
      document.getElementById('player-search')?.focus()
    }
  }, [])

  const players = data?.players ?? []
  const clubs = [...new Set(players.flatMap(p => p.current_club ? [p.current_club] : []))].sort()
  const max = players.reduce((n, p) => Math.max(n, parseValue(p.market_value) ?? 0), 0)
  const results = players.filter(p => (!filters.club || filters.club === p.current_club) && matchesPlayer(p, filters.query))
    .sort((a, b) => {
      if (filters.sort === 'value') {
        const diff = (parseValue(b.market_value) ?? -1) - (parseValue(a.market_value) ?? -1)
        if (diff) return diff
      }
      if (filters.sort === 'date') return (b.updated_at ?? '').localeCompare(a.updated_at ?? '')
      return a.name.localeCompare(b.name, 'fr')
    })

  return (
    <div className="scout">
      <section className="sc-banner">
        <Tactics />
        <div className="sc-intro">
          <div className="sc-kicker">Base de joueurs</div>
          <h1>Explorer les joueurs</h1>
          <div className="sc-counters">
            <span><b>{data ? players.length : isPending ? '…' : MISSING}</b> profils</span>
            <span><b>{data ? clubs.length : isPending ? '…' : MISSING}</b> clubs</span>
            <span><b>{watchlistIds.length}</b> suivis</span>
          </div>
        </div>
      </section>
      <div className="sc-tools">
        <div className="sc-field">
          <Search size={18} />
          <input id="player-search" maxLength={100} className="input" type="search" aria-label="Filtrer par joueur, club, pays ou poste"
            value={filters.query} onChange={e => change({query: e.target.value})}
            onKeyDown={e => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing || loading) return
              if (results.length === 1 && !e.shiftKey) openPlayer(results[0])
              else if (filters.query.trim() && (results.length === 0 || e.shiftKey)) void searchPlayer(filters.query)
            }} placeholder="Saisir un nom de joueur, un club ou un pays…" />
        </div>
        <select className="input" aria-label="Club" value={filters.club} onChange={e => change({club:e.target.value})}>
          <option value="">Tous les clubs</option>
          {clubs.map(c => <option key={c}>{c}</option>)}
        </select>
        <select className="input" aria-label="Trier par" value={filters.sort} onChange={e => change({sort:e.target.value})}>
          <option value="value">Valeur ↓</option><option value="name">Nom de A à Z</option><option value="date">Plus récents</option>
        </select>
        <button className="btn btn-primary" disabled={loading} onClick={() => {
          if (!filters.query.trim()) { setHint(true); document.getElementById('player-search')?.focus() }
          else void searchPlayer(filters.query)
        }}><Globe2 size={17} />{loading ? 'Recherche…' : 'Rechercher en ligne'}</button>
      </div>
      {hint && <p role="status">Saisissez le prénom et le nom du joueur à rechercher dans les sources publiques.</p>}
      {loading && <div className="sc-feedback card" role="status">
        <span>Recherche de <strong>{filters.query}</strong> dans les sources publiques…</span>
        <button className="btn" onClick={cancelSearch}>Annuler</button>
      </div>}
      {error && <div className="sc-feedback error-banner" role="alert">
        {error}<button className="icon-btn" aria-label="Fermer le message" onClick={cancelSearch}><X size={18}/></button>
      </div>}
      {isError && <div role="alert" className="error-banner">Base de joueurs indisponible. {data && 'Dernières fiches en mémoire.'} <button className="btn" onClick={() => void refetch()}>Réessayer</button></div>}
      {isPending && <div className="skeleton view-fallback" aria-label="Chargement des fiches" />}
      {data && <div className="card sc-table">
        <div className="sc-row sc-heading">
          <span aria-live="polite">Joueurs ({results.length})</span><span className="sc-club">Club</span>
          <span>Valeur estimée</span><span className="sc-date">Données du</span><span>Actions</span>
        </div>
        {results.length === 0 && !loading && <div className="empty-state">
          <p>{filters.query.trim() ? 'Aucune fiche locale. Appuyez sur Entrée pour lancer une recherche en ligne.' : 'Aucun joueur ne correspond aux filtres.'}</p>
          {players.length > 0 && <button className="btn" onClick={() => change(defaults)}>Effacer les filtres</button>}
        </div>}
        <ul>{results.slice(0, limit).map(player => <PlayerRow key={player.id ?? player.name} player={player} max={max} />)}</ul>
        {results.length > limit && <button className="btn sc-more" onClick={() => setLimit(n => n + 25)}>Afficher la suite</button>}
      </div>}
      {data && <p className="sc-legend">Les valeurs de marché et les clubs correspondent à la date de chaque fiche. « {MISSING} » signifie « non disponible ».</p>}
    </div>
  )
}
