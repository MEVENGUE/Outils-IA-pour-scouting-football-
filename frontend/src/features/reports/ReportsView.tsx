import { makeReportPdf } from './pdf'
import { Download, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { askCopilot } from '../../api/ai'
import { useApp } from '../../context/AppContext'
import { formatDate, countryName, positionName, formatValue } from '../../utils/profile'
import { getPlayerNote, transfermarktProfile } from '../dashboard/notes'
import type { Player } from '../../types/player'

function facts(player: Player) {
  const lines = [
    'Date de la fiche : ' + formatDate(player.updated_at ?? player.created_at),
    'Club : ' + (player.current_club ?? '—'),
    'Nationalité : ' + countryName(player.nationality),
    'Poste : ' + positionName(player),
    'Valeur de marché estimée : ' + formatValue(player.market_value),
  ]
  if (player.stats_available === true) {
    lines.push('Statistiques · ' + [player.stats_season, player.stats_source].filter(Boolean).join(' · '),
      'Matchs : ' + (player.appearances ?? '—') + '   Buts : ' + (player.goals ?? '—') + '   Passes décisives : ' + (player.assists ?? '—'))
  } else lines.push('Statistiques de match indisponibles.')
  const source = transfermarktProfile(player.source_transfermarkt)
  if (source) lines.push('Source : ' + source.href)
  return lines.join('\n')
}

export default function ReportsView() {
  const { player, aiStatus, setActiveView } = useApp()
  const [include, setInclude] = useState(false)
  const [analysis, setAnalysis] = useState('')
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
      const result = await askCopilot('Prépare un rapport de recrutement qui sépare faits, données manquantes et pistes à vérifier sur le terrain.', player)
      setAnalysis(result.content)
    } catch { setError('Analyse IA indisponible. La fiche reste exportable en PDF.') }
    finally { setBusy(false) }
  }

  async function exportPdf(name: string) {
    try {
      const pdf = await makeReportPdf(name, report)
      pdf.save('xscout-' + name.replace(/[^\p{L}\p{N}]+/gu, '-') + '.pdf')
    } catch { setError('Échec de la création du PDF. Réessayez.') }
  }

  return (
    <section className="card view-card">
      <div className="view-header">
        <div><h2>Rapport · {player.name}</h2><p>Le PDF reprend l’aperçu ci-dessous.</p></div>
        <div className="view-actions">
          <button className="btn" onClick={() => setActiveView('dashboard')}>Voir la fiche</button>
          <button className="btn btn-primary" onClick={() => void exportPdf(player.name)}><Download size={16}/> Exporter en PDF</button>
        </div>
      </div>
      <article style={{ whiteSpace: 'pre-wrap', lineHeight: 1.9, overflowWrap: 'anywhere', paddingBlock: '1.5rem' }}>{report}</article>
      {note && <label><input type="checkbox" checked={include} onChange={e => setInclude(e.target.checked)} /> Inclure mes notes dans le PDF</label>}
      <hr style={{ marginBlock: '1.4rem', border: '1px solid var(--border)' }}/>
      {aiStatus === 'ready' ? <>
        <p>La génération transmet uniquement les données de la fiche à OpenAI. Les notes restent locales.</p>
        <button className="btn" disabled={busy} onClick={generate}><Sparkles size={16}/>{busy ? 'Rédaction…' : 'Générer une analyse IA'}</button>
      </> : <span style={{color:'var(--muted)'}}>L’analyse IA est indisponible. Le rapport est préparé localement.</span>}
      {error && <p role="alert" className="error-banner">{error}</p>}
    </section>
  )
}
