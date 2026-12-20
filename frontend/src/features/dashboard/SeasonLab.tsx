import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChartNoAxesCombined, Download, Pencil, ScanEye, Sparkles } from 'lucide-react'
import { apiFetch } from '../../api/client'
import { useApp } from '../../context/AppContext'
import type { Player } from '../../types/player'
import { archiveOptions, candidates, cupSource, loadClubs, loadCup, type Candidate } from './archives'
import { metricText, metrics, metricValue, roleFor, type AdvancedStats, type MetricKey } from './advanced'
import { noteKey } from './notes'
import { currentStats, groundedAnalysis, period, periodId, playerKey, preferredPeriod, preferredRole, positions, possessionNote, priorityKeys, seasonMessages, statKeys } from './seasonReport'
import { benchmarks, referenceText, type Reference } from './benchmarks'
import { shareSeason } from './copilotSeason'
import ObservationEditor from './ObservationEditor'
import './SeasonLab.css'

function storedObservation(key: string): AdvancedStats | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    if (saved && typeof saved.metrics === 'object' && saved.metrics && typeof saved.competition === 'string'
      && typeof saved.season === 'string' && (saved.team == null || typeof saved.team === 'string')) {
      return { ...saved, source: 'Saisie du recruteur', source_url: '' }
    }
  } catch { /* Stockage privé ou illisible. */ }
}

export default function SeasonLab({ player }: { player: Player }) {
  const identity = noteKey(player) || player.name
  return <SeasonView key={identity + ':' + player.updated_at} player={player} storageKey={'stats:' + identity} />
}

function SeasonView({player, storageKey}: {player: Player, storageKey: string}) {
  const clubs = useQuery({ queryKey: ['club-archive'], queryFn: loadClubs, ...archiveOptions })
  const cup = useQuery({ queryKey: ['cup-archive'], queryFn: loadCup, ...archiveOptions })
  const [custom, setCustom] = useState(() => storedObservation(storageKey))
  const [editing, setEditing] = useState(false)
  const [warning, setWarning] = useState('')
  const [confirmed, setConfirmed] = useState<string[]>([])
  const [selected, setSelected] = useState(() => preferredPeriod.get(playerKey(player)) ?? '')
  function choose(key: string) {
    setSelected(key)
    preferredPeriod.set(playerKey(player), key)
  }
  const [position, setPosition] = useState(() => preferredRole.get(playerKey(player)) ?? roleFor(player.position || player.position_tm || player.position_fbref).label)
  const current = currentStats(player)
  const options: Candidate[] = [
    ...(custom ? [{ data: custom, confirm: false }] : []),
    ...candidates(clubs.data ?? [], player), ...candidates(cup.data ?? [], player),
    ...(current ? [{ data: current, confirm: false }] : []),
  ]
  const choices = options.map(({data, confirm}) => ({
    data, confirm, key: data === custom ? 'manual' : periodId(data),
  }))
  const pending = clubs.isPending || cup.isPending
  const choice = choices.find(o => o.key === selected) ??
    (!pending || custom ? choices.find(o => !o.confirm) ?? choices[0] : undefined)
  const errors = [clubs.isError && 'clubs', cup.isError && 'Coupe du monde'].filter(Boolean)
  const verified = choice && (!choice.confirm || confirmed.includes(choice.key)) ? choice.data : undefined
  const reference = verified ? benchmarks(clubs.data ?? [], player.name, verified, position) : null
  useEffect(() => {
    shareSeason(player, verified, position, reference)
  }, [player, verified, position, reference])

  function save(stats: AdvancedStats) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(stats))
      setWarning('')
    } catch { setWarning('Stockage indisponible. Cette saisie sera perdue en quittant la fiche.') }
    setCustom(stats)
    choose('manual')
    setEditing(false)
  }

  return <section className="sc-lab card" aria-label="Statistiques par poste">
    <div className="lab-head">
      <h2><ChartNoAxesCombined size={22} aria-hidden /> Statistiques par poste</h2>
      {!editing && <button className="btn" onClick={() => setEditing(true)}>
        <Pencil size={15} aria-hidden/>{custom ? 'Modifier ma saisie' : 'Saisir mes statistiques'}
      </button>}
    </div>
    {editing ? <ObservationEditor player={player} initial={custom} onSave={save} onCancel={() => setEditing(false)} /> : <>
      {warning && <p role="alert">{warning}</p>}
      {errors.length > 0 && <p className="lab-info">Archives indisponibles ({errors.join(', ')}).{' '}
        <button className="btn" onClick={() => {
          if (clubs.isError) void clubs.refetch()
          if (cup.isError) void cup.refetch()
        }}>Réessayer</button></p>}
      {choice ? <>
        <div className="lab-filters">
          <label>Période et équipe
            <select className="input" value={choice.key} onChange={event => choose(event.target.value)}>
              {choices.map(({key, data, confirm}) => <option key={key} value={key}>
                {period(data)}{key === 'manual' ? ' (ma saisie)' : confirm && !confirmed.includes(key) ? ' (à confirmer)' : ''}
              </option>)}
            </select>
          </label>
          <label>Poste étudié
            <select className="input" value={position} onChange={event => {
              preferredRole.set(playerKey(player), event.target.value)
              setPosition(event.target.value)
            }}>
              {positions.map(role => <option key={role}>{role}</option>)}
            </select>
          </label>
        </div>
        {choice.confirm && !confirmed.includes(choice.key)
          ? <div className="lab-check">
              <p>Le nom correspond à {player.name}. Vérifiez son équipe pour cette période avant d’utiliser ces chiffres.</p>
              <strong>{period(choice.data)}</strong>
              <button className="btn" onClick={() => setConfirmed([...confirmed, choice.key])}>Confirmer ce joueur</button>
            </div>
          : <Breakdown key={JSON.stringify([choice.key, choice.data.metrics])} player={player} stats={choice.data} position={position} reference={reference} />}
      </> : pending ? <p role="status">Chargement des saisons…</p> :
        <p>Pas de statistiques vérifiables pour ce joueur. Saisissez les chiffres d’une feuille de match ou actualisez la fiche.</p>}
      <details className="lab-info">
        <summary>Sources, couverture et méthode</summary>
        <p>Les données de la fiche, des saisons de club et de la sélection sont présentées séparément.
          La recherche repose sur le nom complet et la vérification de l’équipe. Un changement de club peut nécessiter votre confirmation.</p>
        <p>Clubs · <a href="https://github.com/m-mahadi/top5-football-dataset" target="_blank" rel="noreferrer">Archives de m-mahadi</a>,
          cinq grands championnats européens en 2024/25 et 2025/26. Consultation à des fins d’étude.
          Vérifiez les conditions des sources avant toute réutilisation commerciale.</p>
        <p>Sélections · <a href={cupSource} target="_blank" rel="noreferrer">World Cup 2026 Analytics Platform by Hesham El Alamy</a>.
          Totaux calculés à partir des rapports du FIFA Training Centre. <a href="/data/worldcup26-LICENSE.txt" target="_blank" rel="noreferrer">Crédits et licence CC BY 4.0</a>.</p>
        <p>Une passe clé mène à un tir. Une passe décisive mène à un but. Les xG et les xA sont des estimations du fournisseur.
          N/D signifie « non disponible ». Les taux sont calculés sur les tentatives renseignées.</p>
        <p>Comparaison entre joueurs du même championnat, de la même saison et du même groupe de postes principal FBref.
          Minimum de 900 minutes par joueur et de 10 autres joueurs par mesure. Sont exclus les doublons et les rapprochements incertains.
          Seuils pour les taux de réussite · 100 passes, 30 duels, 20 duels aériens ou 20 dribbles tentés.
          Les ex æquo comptent pour moitié dans le centile. La saison précédente exige le même identifiant, club, championnat et groupe de postes.</p>
      </details>
    </>}
  </section>
}

type ReportProps = {player: Player, stats: AdvancedStats, position: string, reference: Reference | null}

function Breakdown({player, stats, position, reference}: ReportProps) {
  const [per90, setPer90] = useState(false)
  const [group, setGroup] = useState('')
  const role = roleFor(position)
  const minutes = metricValue(stats, 'minutes_played')
  const visible = statKeys.filter(k => metricValue(stats, k) !== null)
  const categories = [...new Set(visible.map(k => metrics[k].group))].filter(g => !['Temps de jeu', 'Équipe'].includes(g))
  const priorities = priorityKeys(stats, position)
  const filtered = group ? visible.filter(k => metrics[k].group === group ||
    (group === 'Passes' && ['assists', 'key_passes', 'xa', 'big_chances_created'].includes(k))) : priorities
  const main: MetricKey[] = ['goals', 'assists', 'pass_accuracy', 'duels_won', 'touches', 'team_possession']
  const headline = main.filter(k => k === 'goals' || k === 'assists' || visible.includes(k))
  return <>
    <div className="lab-context">
      <span>{metricText(stats, 'appearances')} {stats.metrics.appearances === 1 ? 'match' : 'matchs'}{minutes !== null && ' · ' + metricText(stats, 'minutes_played')}</span>
      {stats.source_url ? <a href={stats.source_url} target="_blank" rel="noreferrer">{stats.source} <ArrowUpRight size={13} aria-hidden /></a> : <span>{stats.source}</span>}
      {!!minutes && <div className="lab-switch" role="group" aria-label="Unité des statistiques">
        <button aria-pressed={!per90} onClick={() => setPer90(false)}>Totaux</button>
        <button aria-pressed={per90} onClick={() => setPer90(true)}>Par 90 min</button>
      </div>}
    </div>
    <dl className="lab-scores">
      {headline.map(k => <div key={k}>
        <dt>{metrics[k].label}</dt>
        <dd>{metricText(stats, k, per90)}</dd>
      </div>)}
    </dl>
    {possessionNote(stats) && <p className="lab-explain">{possessionNote(stats)}</p>}
    {per90 && <p className="lab-explain">Les volumes sont ramenés à 90 minutes. Les taux, les matchs et les minutes restent inchangés.</p>}
    {minutes !== null && minutes < 450 && <p className="lab-caution">Moins de cinq matchs complets en temps de jeu. Interprétez les ratios avec prudence.</p>}
    <div className="lab-tabs" role="group" aria-label="Familles de statistiques">
      <button onClick={() => setGroup('')} aria-pressed={!group}>Priorités · {role.label}</button>
      {categories.map(g => <button key={g} aria-pressed={g === group} onClick={() => setGroup(g)}>{g}</button>)}
    </div>
    <div className="lab-readout">
      <dl className="lab-lines">
        {filtered.map(key => <div key={key}>
          <dt>{metrics[key].label}</dt><dd>{metricText(stats, key, per90)}</dd>
          {metrics[key].unit === 'percent' &&
            <span aria-hidden style={{width: metricValue(stats, key) + '%'}}/>}
        </div>)}
      </dl>
      {!filtered.length && <p>Les priorités de ce poste ne sont pas renseignées pour cette période.</p>}
      <aside>
        <h3><ScanEye size={18} aria-hidden/> À observer · {role.label}</h3>
        <p>{role.focus}</p>
        {visible.length < 6 && <p>Couverture partielle. Choisissez une autre période ou complétez une saisie pour analyser les passes et les duels.</p>}
      </aside>
    </div>
    {reference ? <PeerTable reference={reference} /> :
      <p className="lab-explain">Pas de groupe de comparaison fiable pour cette période. Consultez les critères dans la méthode.</p>}
    <Analysis stats={stats} position={position} player={player} reference={reference}/>
  </>
}

function PeerTable({reference}: {reference: Reference}) {
  return <section className="lab-peers">
    <h3>Repères du championnat · {reference.group}</h3>
    <p className="lab-explain">Même saison, au moins 900 minutes. Volumes par 90 minutes et taux en %. Le centile situe une mesure dans le groupe. Il ne note pas le joueur.</p>
    <div className="lab-peer-head" aria-hidden="true">
      <span>Indicateur</span><span>Joueur</span><span>Médiane</span><span>{reference.previousSeason}</span><span>Centile</span>
    </div>
    {reference.rows.map(r => <div key={r.code} className="lab-peer-row">
      <div>{metrics[r.code].label}<small>{r.peers} autres joueurs</small></div>
      <strong><small>Joueur</small>{referenceText(r.value,r.unit)}</strong>
      <span><small>Médiane</small>{referenceText(r.median,r.unit)}</span>
      <span>{reference.previousSeason && <><small>{reference.previousSeason}</small>{referenceText(r.previous,r.unit)}</>}</span>
      <div className="lab-percentile"><meter aria-label={'Centile · ' + metrics[r.code].label} value={r.percentile} max={100}/><b>P{r.percentile}</b></div>
    </div>)}
  </section>
}

function Analysis({stats, position, player, reference}: ReportProps) {
  const { aiStatus } = useApp()
  const [pdfError, setPdfError] = useState(false)
  const messages = seasonMessages(player.name, stats, position, reference, player)
  const result = useQuery({
    queryKey: ['position-report', player.id, messages],
    enabled: false, retry: false, staleTime: Infinity, gcTime: 30 * 60_000,
    queryFn: async () => {
      const response = await apiFetch<{ choices?: {message?: {content?: string}}[] }>('/ai',
        { method: 'POST', body: JSON.stringify({messages}) }, 60_000)
      const content = response.choices?.[0]?.message?.content?.trim()
      if (!content) throw new Error('L’analyse est vide. Réessayez.')
      return groundedAnalysis(stats, content, reference)
    },
  })
  async function download() {
    try {
      setPdfError(false)
      const {makeSeasonPdf} = await import('../reports/seasonPdf')
      const pdf = await makeSeasonPdf(player.name, stats, position, result.data ?? '', reference)
      pdf.save(['xscout', player.name, stats.competition, stats.season, position].join('-').replace(/[^\p{L}\p{N}]+/gu, '-') + '.pdf')
    } catch { setPdfError(true) }
  }
  return <div className="lab-analysis">
    <div className="lab-actions">
      {!result.data && aiStatus === 'ready' &&
        <button className="btn btn-primary" onClick={() => void result.refetch()} disabled={result.isFetching}>
          <Sparkles size={16} aria-hidden/>{result.isFetching ? 'Analyse en cours…' : 'Analyser ce poste avec l’IA'}
        </button>}
      <button className="btn" onClick={() => void download()} disabled={result.isFetching}>
        <Download size={16} aria-hidden/> PDF par poste
      </button>
    </div>
    {result.data ? <article aria-live="polite">
      <h3>Analyse IA · {position}</h3><small>{period(stats)} · À vérifier sur le terrain</small>
      {result.data.split('\n\n').map(section => {
        const [title, ...lines] = section.split('\n')
        return <section className="lab-finding" key={title}><strong>{title}</strong>
          {lines.map(line => line.startsWith('Médiane') ? <small key={line}>{line}</small> : <p key={line}>{line}</p>)}
        </section>
      })}
    </article> : <p className="lab-explain">
      {aiStatus === 'ready' ? 'Sur demande, OpenAI reçoit le nom, le poste, la taille et la date de la fiche, les statistiques sélectionnées et les repères disponibles. Vos notes restent privées.' : 'IA indisponible. Le PDF reste accessible.'}
    </p>}
    {result.error && <p role="alert" className="error-banner">{result.error.message}</p>}
    {pdfError && <p role="alert" className="error-banner">Impossible de créer le PDF.</p>}
  </div>
}
