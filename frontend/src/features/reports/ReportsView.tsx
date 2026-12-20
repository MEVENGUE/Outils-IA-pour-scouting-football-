import { makeReportPdf } from './pdf'
import { Download, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { createPlayerReport } from '../../api/players'
import { useQueryClient } from '@tanstack/react-query'
import './ReportsView.css'
import { useApp } from '../../context/AppContext'
import { formatDate, countryName, positionName, formatValue } from '../../utils/profile'
import { fieldText, formatAnalysis, MISSING } from '../../utils/typography'
import { getPlayerNote, transfermarktProfile } from '../dashboard/notes'
import SeasonLab from '../dashboard/SeasonLab'
import '../dashboard/DashboardView.css'
import type { Player } from '../../types/player'

function facts(player: Player) {
  const lines = [
    'Date de la fiche : ' + formatDate(player.updated_at ?? player.created_at),
    'Club : ' + fieldText(player.current_club),
    'Nationalité : ' + countryName(player.nationality),
    'Poste : ' + positionName(player),
    'Valeur de marché estimée : ' + formatValue(player.market_value),
  ]
  if (player.stats_available === true) {
    lines.push('Statistiques · ' + [player.stats_season, player.stats_source].filter(Boolean).join(' · '),
      'Matchs : ' + (player.appearances ?? MISSING) + '   Buts : ' + (player.goals ?? MISSING) + '   Passes décisives : ' + (player.assists ?? MISSING))
  } else lines.push('Statistiques de match indisponibles.')
  const source = transfermarktProfile(player.source_transfermarkt)
  if (source) lines.push('Source : ' + source.href)
  if (player.source_wikipedia?.startsWith('https://en.wikipedia.org/wiki/')) lines.push('Statistiques : ' + player.source_wikipedia)
  return lines.join('\n')
}

export default function ReportsView() {
  const { player, aiStatus, setActiveView } = useApp()
  const [include, setInclude] = useState(false)
  const [byRole, setByRole] = useState(false)
  const cache = useQueryClient()
  const reportKey = ['report', player?.id, player?.updated_at]
  const [rawAnalysis, setAnalysis] = useState(() =>
    cache.getQueryData<string>(reportKey) ?? (player?.report_generated_at ? player.scouting_report ?? '' : ''))
  const analysis = formatAnalysis(rawAnalysis)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!player) return <section className="card empty-state">
    <p>Choisissez un joueur pour préparer son rapport.</p>
    <button className="btn btn-primary" onClick={() => setActiveView('search')}>Explorer les joueurs</button>
  </section>

  const note = getPlayerNote(player)
  const report = [
    facts(player),
    analysis && 'Analyse IA à vérifier\n' + analysis,
    include && note && 'Notes du recruteur\n' + note,
  ].filter(Boolean).join('\n\n')

  async function generate() {
    setBusy(true)
    setError('')
    try {
      if (!player?.id) throw new Error('Choisissez une fiche enregistrée.')
      const result = await createPlayerReport(player.id)
      cache.setQueryData(reportKey, result.report)
      setAnalysis(result.report)
      void cache.invalidateQueries({queryKey: ['players']})
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Analyse IA indisponible.')
    }
    finally { setBusy(false) }
  }

  async function exportPdf(name: string) {
    try {
      const pdf = await makeReportPdf(name, report)
      pdf.save('xscout-' + name.replace(/[^\p{L}\p{N}]+/gu, '-') + '.pdf')
    } catch { setError('Échec de la création du PDF. Réessayez.') }
  }

  if (byRole) return <div className="dashboard-view">
    <div className="view-header">
      <h2>Rapport par poste · {player.name}</h2>
      <button className="btn" onClick={() => setByRole(false)}>Rapport général</button>
    </div>
    <SeasonLab player={player} />
  </div>

  return (
    <section className="card view-card">
      <div className="view-header">
        <div><h2>Rapport · {player.name}</h2><p>Le rapport général reprend la fiche. Pour étudier une saison, ouvrez le rapport par poste.</p></div>
        <div className="view-actions">
          <button className="btn" onClick={() => setActiveView('dashboard')}>Voir la fiche</button>
          <button className="btn" onClick={() => setByRole(true)}>Rapport par poste</button>
          <button className="btn btn-primary" disabled={busy} onClick={() => void exportPdf(player.name)}><Download size={16}/> Exporter en PDF</button>
        </div>
      </div>
      <div className="report-layout">
        <aside>
          <h3>Fiche de référence</h3>
          <p>{facts(player)}</p>
          {note && <label><input type="checkbox" checked={include} onChange={e => setInclude(e.target.checked)} /> Inclure mes notes dans le PDF</label>}
          {include && note && <p>{note}</p>}
        </aside>
        <article>
          <h3><Sparkles size={18}/> Analyse de recrutement</h3>
          {analysis ? <>
            <small>Analyse IA à vérifier avec vos observations de terrain</small>
            {analysis.split(/\n{2,}/).map((part,i) => {
              const [title, ...body] = part.split('\n')
              return <div key={i}>{body.length > 0 && <h4>{title}</h4>}<p>{body.length ? body.join('\n') : part}</p></div>
            })}
          </> : aiStatus === 'ready' ? <>
            <p>Obtenez une synthèse du profil, des performances disponibles et des points à vérifier lors du prochain match.</p>
            <button className="btn btn-primary" disabled={busy} onClick={generate}><Sparkles size={16}/>{busy ? 'Rédaction en cours…' : 'Générer le rapport IA'}</button>
            <small>Seules les données sportives de la fiche sont envoyées à OpenAI. Le rapport est partagé sur X-SCOUT. Vos notes restent locales.</small>
          </> : <p>L’IA est indisponible sur ce serveur. Vous pouvez exporter la fiche en PDF.</p>}
          {error && <p role="alert" className="error-banner">{error}</p>}
        </article>
      </div>
    </section>
  )
}
