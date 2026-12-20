import { normalize } from '../../utils/profile.ts'
import { metrics, metricValue, roleFor, type AdvancedStats, type MetricKey } from './advanced.ts'
import { clubSource, groups, type Archive } from './archives.ts'

export type Benchmark = {
  code: MetricKey
  unit: '%' | '/90'
  value: number
  median: number
  percentile: number
  peers: number
  previous: number | null
}

export type Reference = { group: string, rows: Benchmark[], previousSeason?: string }

const thresholds: Partial<Record<MetricKey, [MetricKey, number]>> = {
  pass_accuracy: ['passes_attempted', 100], duel_success: ['duels_total', 30],
  aerial_success: ['aerials_total', 20], dribble_success: ['dribbles_attempted', 20],
}
function comparable(stats: AdvancedStats, key: MetricKey) {
  if (['appearances', 'minutes_played', 'clean_sheets', 'team_possession'].includes(key)) return null
  if (metrics[key].unit === 'percent') {
    const rule = thresholds[key]
    if (!rule || (metricValue(stats, rule[0]) ?? 0) < rule[1]) return null
  }
  return metricValue(stats, key, true)
}
const round = (n: number) => Number(n.toFixed(2))
export function benchmarks(archive: Archive[], name: string, stats: AdvancedStats, position: string): Reference | null {
  if (stats.source_url !== clubSource || (metricValue(stats, 'minutes_played') ?? 0) < 900) return null
  const league = archive.filter(r => r.stats.competition === stats.competition && r.stats.source_url === clubSource)
  const season = league.filter(r => r.stats.season === stats.season)
  const normalized = normalize(name)
  const matches = season.filter(r => r.name === normalized && r.stats.team === stats.team)
  if (matches.length !== 1 || !matches[0].group) return null
  const { id, group } = matches[0]
  const counts = new Map<string, number>()
  for (const r of season) counts.set(r.id, (counts.get(r.id) ?? 0) + 1)
  if (counts.get(id) !== 1) return null
  const peers = season.filter(r => r.id !== id && counts.get(r.id) === 1 && r.group === group &&
    (metricValue(r.stats, 'minutes_played') ?? 0) >= 900)
  if (peers.length < 10) return null
  const prior = stats.season === '2025/26' ? league.filter(r => r.id === id && r.name === normalized &&
    r.stats.season === '2024/25') : []
  const previous = prior.length === 1 && prior[0].group === group && prior[0].stats.team === stats.team &&
    (metricValue(prior[0].stats, 'minutes_played') ?? 0) >= 900 ? prior[0].stats : undefined
  const keys: MetricKey[] = [...roleFor(position).priorities, 'key_passes', 'pass_accuracy',
    'duel_success', 'possession_lost', 'recoveries', 'dribbles_completed', 'goals', 'assists', 'touches']
  const rows: Benchmark[] = []
  for (const code of new Set(keys)) {
    if (metrics[code].group === 'Gardien' && group !== 'GK') continue
    const value = comparable(stats, code)
    if (value === null) continue
    const values = peers.map(r => comparable(r.stats, code)).filter(v => v !== null).sort((a,b) => a - b)
    const n = values.length
    if (n < 10) continue
    const median = (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2
    const rank = values.reduce((sum, v) => sum + (v === value ? .5 : v < value ? 1 : 0), 0)
    const before = previous ? comparable(previous, code) : null
    rows.push({code, unit: metrics[code].unit === 'percent' ? '%' : '/90', value: round(value),
      median: round(median), peers: n, percentile: Math.round(100 * rank / n), previous: before === null ? null : round(before)})
    if (rows.length === 8) break
  }
  return rows.length ? {group: groups[group], rows, previousSeason: previous?.season} : null
}

export function referenceText(value: number | null, unit: Benchmark['unit']) {
  return value == null ? 'N/D' : value.toLocaleString('fr-FR', {maximumFractionDigits: 2}) + (unit === '%' ? ' %' : '')
}
