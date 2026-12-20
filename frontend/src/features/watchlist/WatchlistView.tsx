import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Download, Plus, Search, Star, Users } from 'lucide-react'
import { fetchPlayers } from '../../api/players'
import { useApp } from '../../context/AppContext'
import type { Player } from '../../types/player'
import { countryName, formatDate, formatValue, matchesPlayer, parseValue, positionName } from '../../utils/profile'
import { getInitials } from '../../utils/storage'
import { fieldText, MISSING } from '../../utils/typography'
import { stat } from '../compare/metrics'
import { asCsv } from './csv'
import './WatchlistView.css'

function exportList(players: Player[]) {
  const csv = asCsv([
    ['Joueur', 'Club', 'Nationalité', 'Poste', 'Âge', 'Valeur estimée', 'Date de la fiche', 'Saison', 'Matchs', 'Minutes', 'Buts', 'Passes décisives', 'Source des statistiques'],
    ...players.map(p => [
      p.name, p.current_club, countryName(p.nationality), positionName(p), p.age, p.market_value,
      formatDate(p.updated_at || p.created_at), p.stats_season, stat(p, 'appearances'), stat(p, 'minutes_played'),
      stat(p, 'goals'), stat(p, 'assists'), p.stats_source,
    ]),
  ])
  const link = document.createElement('a')
  link.download = 'x-scout-suivi.csv'
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export default function WatchlistView() {
  const { watchlistIds, toggleWatchlist, openPlayer, setCompareA, setCompareB, setActiveView } = useApp()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('recent')
  const [selected, setSelected] = useState<number[]>([])
  const [removed, setRemoved] = useState<number | null>(null)
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['players'],
    queryFn: () => fetchPlayers(),
    enabled: watchlistIds.length > 0,
  })
  const byId = new Map(data?.players.map(p => [p.id, p]))
  const ids = watchlistIds.slice().reverse()
  const missing = ids.filter(id => !byId.has(id))
  const visible = ids.filter(id => {
    const p = byId.get(id)
    return p && matchesPlayer(p, query)
  })
  if (sort === 'name') visible.sort((a, b) => byId.get(a)!.name.localeCompare(byId.get(b)!.name, 'fr'))
  if (sort === 'value') visible.sort((a, b) => (parseValue(byId.get(b)?.market_value) ?? -1) - (parseValue(byId.get(a)?.market_value) ?? -1))
  const pair = selected.filter(id => watchlistIds.includes(id) && byId.has(id))

  function remove(id: number) {
    toggleWatchlist(id)
    setSelected(pair.filter(i => i !== id))
    setRemoved(id)
  }

  function compare() {
    if (pair.length !== 2) return
    setCompareA(byId.get(pair[0])!)
    setCompareB(byId.get(pair[1])!)
    setActiveView('compare')
  }

  return (
    <section className="following">
      <header className="view-header">
        <div>
          <h2>Joueurs suivis <span className="badge">{ids.length}</span></h2>
          <p>Votre sélection sur ce navigateur.</p>
        </div>
        <div className="view-actions">
          <button className="btn" disabled={!visible.length} onClick={() => exportList(visible.map(id => byId.get(id)!))}>
            <Download size={16} /> Exporter en CSV
          </button>
          <button className="btn btn-primary" onClick={() => setActiveView('search')}><Plus size={16} /> Ajouter</button>
        </div>
      </header>
      {removed !== null && !watchlistIds.includes(removed) && (
        <div className="follow-alert" role="status">
          {byId.get(removed)?.name || 'Profil'} retiré du suivi.
          <button className="btn" onClick={() => { toggleWatchlist(removed); setRemoved(null) }}>Annuler</button>
        </div>
      )}
      {!ids.length ? (
        <div className="card follow-empty">
          <Star size={30} />
          <strong>Aucun joueur suivi</strong>
          <span>Utilisez l’étoile d’une fiche pour retrouver le joueur ici.</span>
          <button className="btn" onClick={() => setActiveView('search')}>Explorer les joueurs <ArrowUpRight size={15} /></button>
        </div>
      ) : isLoading ? <div className="skeleton follow-loading" role="status" aria-label="Chargement du suivi" /> : (
        <>
          {isError && (
            <div className="error-banner" role="alert">
              Impossible de synchroniser les profils. <button className="btn" onClick={() => refetch()}>Réessayer</button>
            </div>
          )}
          {data && (
            <div className="card follow-list">
              <div className="follow-tools">
                <label>
                  <Search size={16} />
                  <input className="input" type="search" aria-label="Filtrer les joueurs suivis" placeholder="Joueur, club, pays…" value={query} onChange={e => setQuery(e.target.value)} />
                </label>
                <select className="input" aria-label="Trier les joueurs" value={sort} onChange={e => setSort(e.target.value)}>
                  <option value="recent">Derniers ajouts</option>
                  <option value="name">Nom de A à Z</option>
                  <option value="value">Valeur décroissante</option>
                </select>
                <button className="btn" disabled={pair.length !== 2} onClick={compare}><Users size={16} /> Comparer ({pair.length}/2)</button>
              </div>
              <p role="status">
                {visible.length} profil{visible.length !== 1 ? 's' : ''} à exporter · {pair.length
                  ? pair.map(id => byId.get(id)!.name).join(' / ')
                  : 'Cochez deux joueurs pour les comparer.'}
                {!!pair.length && <button className="follow-clear" onClick={() => setSelected([])}>Désélectionner</button>}
              </p>
              {visible.map(id => {
                const p = byId.get(id)!
                const checked = pair.includes(id)
                return (
                  <div key={id} className="follow-player">
                    <input type="checkbox" checked={checked} aria-label={'Comparer ' + p.name} disabled={!checked && pair.length >= 2}
                      onChange={() => setSelected(checked ? pair.filter(i => i !== id) : [...pair, id])} />
                    <button className="follow-name" onClick={() => openPlayer(p)}>
                      <span aria-hidden="true">{getInitials(p.name)}</span>
                      <span><strong>{p.name} <ArrowUpRight size={14} /></strong>
                        <small>{[p.current_club, positionName(p), countryName(p.nationality)].filter(s => fieldText(s) !== MISSING).join(' · ')}</small>
                      </span>
                    </button>
                    <div className="follow-market">
                      <strong>{formatValue(p.market_value)}</strong>
                      <small>Fiche du {formatDate(p.updated_at || p.created_at)}</small>
                    </div>
                    <button className="btn follow-remove" aria-label={'Retirer ' + p.name + ' du suivi'} title="Retirer du suivi" onClick={() => remove(id)}>
                      <Star size={17} fill="currentColor" />
                    </button>
                  </div>
                )
              })}
              {!visible.length && !!query && (
                <div className="follow-empty">
                  Aucun profil ne correspond au filtre.
                  <button className="btn" onClick={() => setQuery('')}>Effacer le filtre</button>
                </div>
              )}
              {missing.map(id => (
                <div className="follow-alert" key={id}>
                  Profil n° {id} absent de la base.
                  <button className="btn" onClick={() => remove(id)}>Retirer du suivi</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
