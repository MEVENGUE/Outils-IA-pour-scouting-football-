import { useId, useState, type FormEvent } from 'react'
import { ChevronDown, ClipboardPenLine, LockKeyhole, Save } from 'lucide-react'
import type { Player } from '../../types/player'
import { positionName } from '../../utils/profile'
import { metrics, metricText, roleFor, type AdvancedStats, type MetricKey } from './advanced'
import { checkObservation, metricKeys, observationDraft, type ObservationDraft } from './observation'
import './ObservationEditor.css'

type Props = {
  initial?: AdvancedStats
  onSave: (stats: AdvancedStats) => void
  onCancel: () => void
  player: Player
}

const scope = [
  ['season', 'Saison ou date du match', '2025/26 ou 12/03/2026'],
  ['competition', 'Compétition ou rencontre', 'Ligue 1 ou Lille contre Lyon'],
  ['team', 'Équipe (facultatif)', 'Club ou sélection'],
] as const

const time = metrics.minutes_played.group
const groups = [...new Set(metricKeys.map(key => metrics[key].group).filter(group => group !== time))]

export default function ObservationEditor({ player, initial, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(() => observationDraft(player, initial))
  const [submitted, setSubmitted] = useState(false)
  const { stats, errors, automatic } = checkObservation(draft)
  const id = useId()
  const role = roleFor(positionName(player))
  const priority = role.priorities.map(key => metrics[key].group).find(group => group !== time)

  function change(key: keyof ObservationDraft, value: string) {
    const next = { ...draft, [key]: value }
    for (const rate of automatic) delete next[rate]
    setDraft(next)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    const first = Object.keys(errors)[0]
    if (!first) return onSave(stats)
    const field = event.currentTarget.elements.namedItem(first)
    if (field instanceof HTMLInputElement) {
      const section = field.closest('details')
      if (section) section.open = true
      field.focus()
    }
  }

  function field(key: keyof ObservationDraft, label: string, placeholder?: string) {
    const error = submitted && errors[key]
    const metric = key !== 'season' && key !== 'team' && key !== 'competition' ? key : null
    const calculated = metric && automatic.has(metric)
    const unit = metric && metrics[metric].unit
    const errorId = `${id}-${key}`
    return (
      <label key={key} className="observation-field">
        <span>{label}{unit === 'percent' && ' (%)'}{calculated && <em>Calculé</em>}</span>
        <input
          className="input" name={key}
          inputMode={!unit ? 'text' : unit === 'decimal' || unit === 'percent' ? 'decimal' : 'numeric'}
          maxLength={metric ? 16 : 60}
          placeholder={placeholder ?? (unit === 'percent' ? '0 à 100' : undefined)}
          required={key === 'season' || key === 'competition'}
          readOnly={!!calculated}
          value={calculated ? metricText(stats, metric) : draft[key] ?? ''}
          onChange={event => change(key, event.target.value)}
          aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
        />
        {error && <span className="observation-error" id={errorId}>{error}</span>}
      </label>
    )
  }

  function metricField(key: MetricKey) {
    return field(key, metrics[key].label)
  }

  return (
    <form className="observation-editor" noValidate autoComplete="off" onSubmit={submit} aria-labelledby={id}>
      <div>
        <h3 id={id}><ClipboardPenLine size={18} aria-hidden /> Saisie du recruteur</h3>
        <p>Indiquez les totaux de {player.name} pour un match ou une saison.
          {' '}Laissez les valeurs inconnues vides. Un zéro sera compté.
          {initial && ' L’enregistrement remplace votre saisie précédente.'}</p>
      </div>
      <div className="observation-grid">
        {scope.map(([key, label, hint]) => field(key, label, hint))}
        {metricKeys.filter(key => metrics[key].group === time).map(metricField)}
      </div>
      <div className="observation-groups">
        {[...groups].sort((a, b) => Number(b === priority) - Number(a === priority)).map(group => {
          const keys = metricKeys.filter(key => metrics[key].group === group)
          const count = keys.filter(key => stats.metrics[key] != null).length
          const invalid = submitted && keys.some(key => errors[key])
          return (
            <details key={group} open={group === priority}>
              <summary>
                <ChevronDown size={16} aria-hidden />
                {group}
                <span className={invalid ? 'observation-error' : undefined} title="Statistiques saisies">
                  {invalid ? 'À vérifier' : `${count} / ${keys.length}`}
                </span>
              </summary>
              <div className="observation-grid">{keys.map(metricField)}</div>
            </details>
          )
        })}
      </div>
      <p className="observation-privacy">
        <LockKeyhole size={15} aria-hidden />
        Données enregistrées dans ce navigateur et transmises à OpenAI uniquement si vous lancez une analyse IA.
      </p>
      {submitted && Object.keys(errors).length > 0 && (
        <p role="alert" className="observation-error">Corrigez les champs signalés avant d’enregistrer.</p>
      )}
      <div className="observation-actions">
        <button type="button" className="btn" onClick={onCancel}>Annuler</button>
        <button type="submit" className="btn btn-primary"><Save size={16} aria-hidden /> Enregistrer</button>
      </div>
    </form>
  )
}
