import type { Player } from '../../types/player.ts'
import { fieldText, MISSING } from '../../utils/typography.ts'
import { metrics, ratios, totals, type AdvancedStats, type MetricKey } from './advanced.ts'

export type ObservationDraft = {
  season: string
  competition: string
  team: string
} & Partial<Record<MetricKey, string>>

export const metricKeys = Object.keys(metrics) as MetricKey[]

const limits: [MetricKey, MetricKey][] = [
  ...Object.entries(totals) as [MetricKey, MetricKey][],
  ['goals', 'shots_on_target'], ['goals', 'shots'],
  ['passes_final_third', 'passes_completed'], ['long_balls_completed', 'passes_completed'],
  ['aerials_total', 'duels_total'], ['aerials_won', 'duels_won'], ['physical_duels_won', 'duels_won'],
]

const successes: Partial<Record<MetricKey, MetricKey>> = {
  successful_crosses_rate: 'crosses_completed',
  save_percentage: 'saves',
}

export function observationDraft(player: Player, initial?: AdvancedStats): ObservationDraft {
  const club = fieldText(player.current_club)
  const draft: ObservationDraft = {
    season: initial?.season ?? '',
    competition: initial?.competition ?? '',
    team: initial ? initial.team ?? '' : club === MISSING ? '' : club,
  }
  for (const key of metricKeys) {
    const value = initial?.metrics[key]
    if (value != null) draft[key] = String(value).replace('.', ',')
  }
  return draft
}

function maximum(key: MetricKey) {
  if (key === 'appearances') return 200
  switch (metrics[key].unit) {
    case 'percent': return 100
    case 'minutes': return 30_000
    case 'decimal': return 1_000
    case 'count': return 100_000
  }
}

export function checkObservation(draft: ObservationDraft) {
  const errors: Partial<Record<keyof ObservationDraft, string>> = {}
  const automatic = new Set<MetricKey>()
  const team = draft.team.trim()
  const stats: AdvancedStats = {
    source: 'Saisie du recruteur', source_url: '',
    season: draft.season.trim(), competition: draft.competition.trim(),
    ...(team ? { team } : {}), metrics: {},
  }
  if (!stats.season) errors.season = 'Indiquez la saison ou la date du match.'
  if (!stats.competition) errors.competition = 'Indiquez la compétition ou la rencontre.'
  for (const key of ['season', 'competition', 'team'] as const) {
    if (draft[key].length > 60) errors[key] = 'Limitez ce champ à 60 caractères.'
  }

  const values = stats.metrics
  for (const key of metricKeys) {
    const input = draft[key]?.trim()
    if (!input) continue
    const whole = metrics[key].unit === 'count' || metrics[key].unit === 'minutes'
    const valid = whole ? /^\d+$/.test(input) : /^\d+(?:[.,]\d+)?$/.test(input)
    const value = Number(input.replace(',', '.'))
    const max = maximum(key)
    if (!valid || value > max) {
      errors[key] = `Saisissez un ${whole ? 'entier' : 'nombre'} entre 0 et ${max.toLocaleString('fr-FR')}.`
    } else {
      values[key] = value
    }
  }

  if (values.appearances === 0 && values.minutes_played) {
    errors.minutes_played = 'Vérifiez le temps de jeu ou le nombre de matchs.'
  }
  for (const [key, total] of limits) {
    if (values[key] != null && values[total] != null && values[key] > values[total]) {
      errors[key] = `Ce nombre dépasse le total « ${metrics[total].label} » (${values[total]}).`
    }
  }

  // Les taux calculés restent dérivés des volumes, y compris après une modification.
  for (const key of metricKeys) {
    const pair = ratios[key]
    const won = pair?.[0] ?? successes[key]
    if (!won) continue
    const attempted = pair && values[pair[1]]
    if (attempted === 0 || (attempted != null && values[won] != null)) {
      automatic.add(key)
      delete values[key]
      delete errors[key]
    } else if (values[won] != null && values[key] != null && (values[won] === 0) !== (values[key] === 0)) {
      errors[key] = `Vérifiez la cohérence avec « ${metrics[won].label} ».`
    }
  }
  if (!Object.keys(values).length && !metricKeys.some(key => errors[key])) {
    errors.appearances = 'Renseignez au moins une statistique dans la fiche.'
  }
  return { stats, errors, automatic }
}
