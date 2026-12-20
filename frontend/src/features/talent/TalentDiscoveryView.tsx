import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { fetchPlayers } from '../../api/players'
import { useApp } from '../../context/AppContext'
import { formatValue, parseValue, formatDate } from '../../utils/profile'
import { archiveOptions, loadClubs, loadCup, seasonRows } from '../dashboard/archives'
import { metricText, metrics, metricValue, type MetricKey } from '../dashboard/advanced'
import { period, periodId, playerKey, preferredPeriod, statKeys } from '../dashboard/seasonReport'
import type { Player } from '../../types/player'
import './TalentDiscoveryView.css'

export default function TalentDiscoveryView() {
  const { openPlayer } = useApp()
  const [season, setSeason] = useState('2025/26')
  const [measure, setMeasure] = useState<'goals' | 'assists' | 'value'>('value')
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ['players'], queryFn: () => fetchPlayers() })
  if (isPending) return <div className="skeleton view-fallback" />
  if (isError) return <button className="btn" onClick={() => void refetch()}>Base indisponible · Réessayer</button>
  const rows = data.players.flatMap(player => {
    const n = measure === 'value' ? parseValue(player.market_value) : player.stats_available ? player[measure] : null
    return n == null ? [] : [{player, n}]
  }).sort((a,b) => b.n - a.n)

  return (
    <section className="card view-card">
      <div className="view-header">
        <div>
          <h2>Statistiques des joueurs</h2>
          <p>Choisissez une période, puis un indicateur. Ouvrez un joueur pour analyser son poste.</p>
        </div>
        <select className="input" aria-label="Période" value={season} onChange={e => setSeason(e.target.value)}>
          <option value="2025/26">Clubs · 2025/26</option>
          <option value="2024/25">Clubs · 2024/25</option>
          <option value="2026">Coupe du monde 2026</option>
          <option value="">Fiches et valeurs de marché</option>
        </select>
      </div>
      {season ? <Ranking key={season} players={data.players} season={season} /> : <>
      <div className="rank-filters">
        <select className="input" aria-label="Indicateur" value={measure} onChange={e => setMeasure(e.target.value as typeof measure)}>
          <option value="value">Valeur de marché</option><option value="goals">Buts</option><option value="assists">Passes décisives</option>
        </select>
        <span>{rows.length} profils sur {data.players.length}. Les dates et les saisons peuvent différer.</span>
      </div>
      {rows.length === 0 && <div className="empty-state">Aucune donnée vérifiable pour cet indicateur.</div>}
      <div className="list-stack">
        {rows.map(({player,n}) => (
          <button className="btn list-row" key={player.id} onClick={() => { preferredPeriod.delete(playerKey(player)); openPlayer(player) }}>
            <strong>{player.name}</strong>
            <span className="list-row__meta">{player.current_club} · {measure === 'value' ? formatDate(player.updated_at) : player.stats_season ?? 'Saison inconnue'}</span>
            <span className="badge metric">{measure === 'value' ? formatValue(player.market_value) : n}</span>
          </button>
        ))}
      </div>
      </>}
    </section>
  )
}

function Ranking({players, season}: {players: Player[], season: string}) {
  const { openPlayer } = useApp()
  const isCup = season === '2026'
  const archive = useQuery({ queryKey: [isCup ? 'cup-archive' : 'club-archive'], queryFn: isCup ? loadCup : loadClubs, ...archiveOptions })
  const [key, setKey] = useState<MetricKey>('pass_accuracy')
  const [per90, setPer90] = useState(false)
  const [league, setLeague] = useState('')
  if (archive.isPending) return <p role="status">Chargement des statistiques…</p>
  if (archive.isError) return <button className="btn" onClick={() => void archive.refetch()}>Archive indisponible · Réessayer</button>
  const matched = seasonRows(archive.data, players, season)
  const leagues = [...new Set(matched.map(row => row.stats.competition))]
  const available = statKeys.filter(k => matched.some(row => metricValue(row.stats, k) !== null))
  const metric = available.includes(key) ? key : available[0]
  if (!metric) return <p className="empty-state">Aucune correspondance confirmée pour cette période. Ouvrez la fiche pour vérifier l’équipe.</p>
  const allowRate = !isCup && metrics[metric].unit !== 'percent' && !['minutes_played','appearances','clean_sheets'].includes(metric)
  const rate = per90 && allowRate
  const rows = matched.flatMap(({player, stats}) => {
    const n = metricValue(stats, metric, rate)
    if (n == null || (league && league !== stats.competition)) return []
    return [{player, stats, n}]
  }).sort((a,b) => b.n - a.n)
  return <>
    <div className="rank-filters">
      <select className="input" aria-label="Indicateur" value={metric} onChange={e => setKey(e.target.value as MetricKey)}>
        {[...new Set(available.map(k => metrics[k].group))].map(group =>
          <optgroup key={group} label={group}>
            {available.filter(k => metrics[k].group === group).map(k =>
              <option key={k} value={k}>{metrics[k].label}</option>)}
          </optgroup>)}
      </select>
      {!isCup && <select className="input" aria-label="Championnat" value={league} onChange={e => setLeague(e.target.value)}>
        <option value="">Tous les championnats</option>
        {leagues.map(name => <option key={name}>{name}</option>)}
      </select>}
      {allowRate && <label><input type="checkbox" checked={per90} onChange={e => setPer90(e.target.checked)} /> Par 90 min</label>}
    </div>
    <p className="rank-coverage">{rows.length} sur {players.length} profils. Seuls les joueurs dont le nom et l’équipe correspondent à l’archive figurent ici. Vérifiez le temps de jeu avant de comparer.</p>
    {!rows.length && <p>Aucune valeur disponible pour cette sélection.</p>}
    <div className="list-stack">
      {rows.map(({player, stats}) => (
        <button className="btn list-row" key={player.id} onClick={() => {
          preferredPeriod.set(playerKey(player), periodId(stats))
          openPlayer(player)
        }}>
          <strong>{player.name}</strong>
          <span className="list-row__meta">{period(stats)} · {isCup ? metricText(stats,'appearances') + ' matchs' : metricText(stats,'minutes_played')}</span>
          <span className="badge metric">{metricText(stats, metric, rate)}</span>
        </button>
      ))}
    </div>
  </>
}
