import { useState } from 'react'
import { ChartNoAxesColumn } from 'lucide-react'
import type { Player } from '../../types/player'
import { displayStat, performance, sourceLabel } from '../compare/metrics'
import { performanceFor } from './performance'
import './PerformanceCharts.css'

export default function PerformanceCharts({ player }: { player: Player }) {
  const [normalized, setNormalized] = useState(false)
  const data = performanceFor(player)
  const per90 = Boolean(data?.canNormalize && normalized)
  const { goals, assists, contributions } = performance(player, per90)

  return (
    <section className="card scout-performance">
      <h3><ChartNoAxesColumn size={19} aria-hidden /> Statistiques de la fiche</h3>
      {data ? (
        <>
          <small>{[sourceLabel(player.stats_source), player.stats_season].filter(Boolean).join(' · ')}</small>
          <dl className="scout-minutes">
            <div><dt>Matchs</dt><dd>{displayStat(data.matches)}</dd></div>
            <div><dt>Minutes</dt><dd>{displayStat(data.minutes)}</dd></div>
            <div><dt>Jaunes</dt><dd>{displayStat(data.yellow)}</dd></div>
            <div><dt>Rouges</dt><dd>{displayStat(data.red)}</dd></div>
          </dl>
          {(goals !== null || assists !== null) && (
            <>
              {data.canNormalize && (
                <div className="score-toggle" role="group" aria-label="Calcul des contributions">
                  <button aria-pressed={!per90} onClick={() => setNormalized(false)}>Totaux</button>
                  <button aria-pressed={per90} onClick={() => setNormalized(true)}>Par 90 min</button>
                </div>
              )}
              <dl className="scout-goals">
                <div><dt>Buts</dt><dd>{displayStat(goals, per90)}</dd></div>
                <div><dt>Passes décisives</dt><dd>{displayStat(assists, per90)}</dd></div>
                <div><dt>Buts + passes</dt><dd>{displayStat(contributions, per90)}</dd></div>
              </dl>
              {data.goalShare !== null && (
                <div className="score-share" aria-hidden>
                  <div style={{ width: data.goalShare * 100 + '%' }} />
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <p className="scout-unavailable">
          Les statistiques de match ne sont pas disponibles pour cette fiche.
        </p>
      )}
    </section>
  )
}
