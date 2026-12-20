import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, ArrowUpRight, ChartNoAxesColumn, Plus, Star, Users } from 'lucide-react'
import { fetchPlayers } from '../../api/players'
import { useApp } from '../../context/AppContext'
import type { Player } from '../../types/player'
import { countryName, formatDate, formatValue, parseValue, positionName } from '../../utils/profile'
import { getInitials } from '../../utils/storage'
import { fieldText, MISSING } from '../../utils/typography'
import { displayStat, performance, samePlayer, sourceLabel, stat } from './metrics'
import './CompareView.css'

export default function CompareView() {
  const { compareA, compareB, setCompareA, setCompareB, setActiveView } = useApp()
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['players'], queryFn: () => fetchPlayers() })
  const players = [...(data?.players ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  // Les fiches déjà ouvertes restent utilisables si la base ne répond plus.
  for (const selected of [compareA, compareB]) {
    if (selected && !players.some(p => samePlayer(p, selected))) players.push(selected)
  }
  const a = compareA && players.find(p => samePlayer(p, compareA))
  const b = compareB && players.find(p => samePlayer(p, compareB) && (!a || !samePlayer(a, p)))

  return (
    <section className="duel">
      <header className="view-header">
        <div>
          <h2>Comparateur</h2>
          <p>Choisissez deux joueurs de la base pour confronter leurs profils.</p>
        </div>
        <button className="btn" onClick={() => setActiveView('search')}><Plus size={16} /> Chercher un joueur</button>
      </header>
      {isError && (
        <div className="error-banner" role="alert">
          Base indisponible. <button className="btn" onClick={() => refetch()}>Réessayer</button>
        </div>
      )}
      <div className="duel-pair">
        <PlayerSlot side="A" selected={a} other={b} players={players} onChange={setCompareA} />
        <button className="btn duel-swap" disabled={!a && !b} title="Inverser les joueurs" aria-label="Inverser les joueurs"
          onClick={() => { setCompareA(b ?? null); setCompareB(a ?? null) }}>
          <ArrowLeftRight size={17} />
        </button>
        <PlayerSlot side="B" selected={b} other={a} players={players} onChange={setCompareB} />
      </div>
      {a && b ? (
        <Comparison a={a} b={b} />
      ) : (
        <div className="duel-help card" role="status">
          <Users size={24} />
          {isLoading ? 'Chargement des profils…' : players.length < 2
            ? 'Ajoutez des joueurs à la base pour lancer une comparaison.'
            : 'Sélectionnez deux profils distincts. La comparaison s’affichera ici.'}
        </div>
      )}
    </section>
  )
}

interface SlotProps {
  side: 'A' | 'B'
  selected?: Player | null
  other?: Player | null
  players: Player[]
  onChange: (player: Player | null) => void
}

function PlayerSlot({ side, selected, other, players, onChange }: SlotProps) {
  const { openPlayer, toggleWatchlist, watchlistIds } = useApp()
  const options = players.filter(p => !other || !samePlayer(other, p))
  const id = selected?.id
  const tracked = id != null && watchlistIds.includes(id)
  return (
    <div className="card duel-player" data-side={side}>
      <label>
        <span>Joueur {side}</span>
        <select className="input" value={selected ? options.indexOf(selected) : -1}
          onChange={event => onChange(options[Number(event.target.value)] ?? null)}>
          <option value={-1}>Choisir un joueur</option>
          {options.map((p, index) => (
            <option key={p.id ?? index} value={index}>{p.name}{p.current_club && ' · ' + p.current_club}</option>
          ))}
        </select>
      </label>
      {selected && (
        <div className="duel-identity">
          <span aria-hidden="true">{getInitials(selected.name)}</span>
          <button onClick={() => openPlayer(selected)}>
            <strong>{selected.name} <ArrowUpRight size={14} /></strong>
            <small>{selected.current_club || 'Club non renseigné'}</small>
          </button>
          {id != null && (
            <button className="btn" aria-label={'Suivre ' + selected.name} aria-pressed={tracked}
              title={tracked ? 'Retirer du suivi' : 'Suivre ce joueur'} onClick={() => toggleWatchlist(id)}>
              <Star size={17} fill={tracked ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Comparison({ a, b }: { a: Player; b: Player }) {
  const [per90, setPer90] = useState(false)
  const left = parseValue(a.market_value)
  const right = parseValue(b.market_value)
  const hasData = [a, b].some(p => stat(p, 'minutes_played') !== null || stat(p, 'appearances') !== null ||
    Object.values(performance(p, false)).some(n => n !== null))
  const canNormalize = [a, b].every(p => stat(p, 'minutes_played') && Object.values(performance(p, false)).some(n => n !== null))
  const normalized = per90 && canNormalize
  const first = performance(a, normalized)
  const second = performance(b, normalized)
  const fields = [
    ['Nationalité', countryName(a.nationality), countryName(b.nationality)],
    ['Poste', positionName(a), positionName(b)],
    ['Âge', a.age ? a.age + ' ans' : MISSING, b.age ? b.age + ' ans' : MISSING],
    ['Taille', fieldText(a.height), fieldText(b.height)],
    ['Poids', fieldText(a.weight), fieldText(b.weight)],
    ['Fin de contrat', fieldText(a.contract_expires), fieldText(b.contract_expires)],
  ].filter(([, x, y]) => x !== MISSING || y !== MISSING)
  const metrics = [
    ['Buts', first.goals, second.goals],
    ['Passes décisives', first.assists, second.assists],
    ['Buts + passes', first.contributions, second.contributions],
    ['Cartons jaunes', first.yellow, second.yellow],
    ['Cartons rouges', first.red, second.red],
  ] as const
  return (
    <div className="card duel-detail">
      <table>
        <caption>Profil et marché</caption>
        <thead><tr><th scope="col">{a.name}</th><th scope="col">Critère</th><th scope="col">{b.name}</th></tr></thead>
        <tbody>
          <Row label="Valeur estimée" x={formatValue(a.market_value)} y={formatValue(b.market_value)} vx={left} vy={right} />
          {fields.map(([label, x, y]) => <Row key={label} label={label} x={x} y={y} />)}
          <Row label="Fiche du" x={formatDate(a.updated_at || a.created_at)} y={formatDate(b.updated_at || b.created_at)} />
        </tbody>
      </table>
      <div className="duel-stats">
        <h3>Performances</h3>
        {canNormalize && (
          <div role="group" aria-label="Affichage des statistiques">
            <button className="btn" aria-pressed={!normalized} onClick={() => setPer90(false)}>Totaux</button>
            <button className="btn" aria-pressed={normalized} onClick={() => setPer90(true)}>Par 90 min</button>
          </div>
        )}
      </div>
      {!hasData ? (
        <div className="duel-help">
          <ChartNoAxesColumn size={24} /> Aucune statistique de match disponible pour ces deux fiches.
        </div>
      ) : (
        <>
          {a.stats_season && b.stats_season && a.stats_season !== b.stats_season &&
            <p className="duel-warning">Ces statistiques couvrent des saisons différentes.</p>}
          <table aria-label={normalized ? 'Performances par 90 minutes' : 'Performances cumulées'}>
            <thead><tr><th scope="col">{a.name}</th><th scope="col">Indicateur</th><th scope="col">{b.name}</th></tr></thead>
            <tbody>
              <Row label="Saison" x={fieldText(a.stats_season)} y={fieldText(b.stats_season)} />
              <Row label="Source" x={sourceLabel(a.stats_source)} y={sourceLabel(b.stats_source)} />
              <Row label="Matchs" x={displayStat(stat(a, 'appearances'))} y={displayStat(stat(b, 'appearances'))} />
              <Row label="Minutes" x={displayStat(stat(a, 'minutes_played'))} y={displayStat(stat(b, 'minutes_played'))} />
              {metrics.map(([label, x, y]) => x === null && y === null ? null :
                <Row key={label} label={label} x={displayStat(x, normalized)} y={displayStat(y, normalized)} vx={x} vy={y} />)}
            </tbody>
          </table>
        </>
      )}
      <p className="duel-note">« {MISSING} » signifie « non disponible ». {normalized && 'Seuls les buts, passes et cartons sont ramenés à 90 minutes.'}</p>
    </div>
  )
}

function Row({ label, x, y, vx, vy }: { label: string; x: string; y: string; vx?: number | null; vy?: number | null }) {
  const scale = vx != null && vy != null ? Math.max(vx, vy) : 0
  return (
    <tr>
      <td>{x}{scale > 0 && <span aria-hidden="true" style={{ width: (vx! / scale) * 100 + '%' }} />}</td>
      <th scope="row">{label}</th>
      <td>{y}{scale > 0 && <span aria-hidden="true" style={{ width: (vy! / scale) * 100 + '%' }} />}</td>
    </tr>
  )
}
