import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { fetchPlayers } from '../../api/players'
import { useApp } from '../../context/AppContext'
import { formatValue, parseValue, formatDate } from '../../utils/profile'

export default function TalentDiscoveryView() {
  const { openPlayer } = useApp()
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
          <p>{rows.length} sur {data.players.length} profils renseignés. Les dates et les saisons peuvent différer.</p>
        </div>
        <select className="input" aria-label="Indicateur" value={measure} onChange={e => setMeasure(e.target.value as typeof measure)}>
          <option value="value">Valeur de marché</option><option value="goals">Buts</option><option value="assists">Passes décisives</option>
        </select>
      </div>
      {rows.length === 0 && <div className="empty-state">Aucune donnée vérifiable pour cet indicateur.</div>}
      <div className="list-stack">
        {rows.map(({player,n}) => (
          <button className="btn list-row" key={player.id} onClick={() => openPlayer(player)}>
            <strong>{player.name}</strong>
            <span className="list-row__meta">{player.current_club} · {measure === 'value' ? formatDate(player.updated_at) : player.stats_season ?? 'Saison inconnue'}</span>
            <span className="badge success">{measure === 'value' ? formatValue(player.market_value) : n}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
