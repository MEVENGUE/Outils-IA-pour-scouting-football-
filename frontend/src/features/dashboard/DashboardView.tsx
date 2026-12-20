import { ArrowLeft, FileText, GitCompareArrows, RefreshCw, Star, UserRoundSearch } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { noteKey } from './notes'
import PlayerProfileCard from './PlayerProfileCard'
import PlayerNotes from './PlayerNotes'
import SeasonLab from './SeasonLab'
import PerformanceCharts from './PerformanceCharts'
import './DashboardView.css'

export default function DashboardView() {
  const {
    player, loading, error, searchPlayer, cancelSearch, watchlistIds, toggleWatchlist,
    setActiveView, comparePlayer,
  } = useApp()

  if (loading) {
    return (
      <div className="card scout-placeholder" role="status">
        <div className="skeleton" aria-hidden />
        <p>Chargement de la fiche…</p>
        <button className="btn" onClick={cancelSearch}>Annuler</button>
      </div>
    )
  }

  if (!player) {
    return (
      <div className="card scout-placeholder">
        <UserRoundSearch size={36} aria-hidden />
        <h2>Choisissez un joueur à observer</h2>
        {error && <p className="error-banner" role="alert">{error}</p>}
        <button className="btn btn-primary" onClick={() => setActiveView('search')}>Explorer les joueurs</button>
      </div>
    )
  }

  const { id } = player
  const following = id != null && watchlistIds.includes(id)
  const key = noteKey(player)

  return (
    <div className="dashboard-view">
      <button className="scout-back" onClick={() => setActiveView('search')}>
        <ArrowLeft size={16} aria-hidden /> Explorer les joueurs
      </button>
      {error && <div className="error-banner" role="alert">{error}</div>}
      <PlayerProfileCard player={player}>
        {id != null && (
          <button className="btn btn-primary" aria-pressed={following} onClick={() => toggleWatchlist(id)}>
            <Star size={16} fill={following ? 'currentColor' : 'none'} aria-hidden />
            {following ? 'Retirer du suivi' : 'Suivre'}
          </button>
        )}
        <button className="btn" onClick={() => comparePlayer(player)}><GitCompareArrows size={16} aria-hidden /> Comparer</button>
        <button className="btn" onClick={() => setActiveView('reports')}>
          <FileText size={16} aria-hidden /> Rapport IA et PDF
        </button>
        <button className="btn" onClick={() => void searchPlayer(player.name)}><RefreshCw size={16}/> Actualiser en ligne</button>
      </PlayerProfileCard>
      <SeasonLab player={player} />
      <div className="scout-detail">
        <PerformanceCharts player={player} key={key ?? player.name} />
        {key && <PlayerNotes key={'notes-' + key} player={player} storageKey={key} />}
      </div>
    </div>
  )
}
