import type { Player } from '../../types/player'
import { normalize } from '../../utils/profile.ts'
import { MISSING } from '../../utils/typography.ts'

type Stat = 'appearances' | 'minutes_played' | 'goals' | 'assists' | 'yellow_cards' | 'red_cards'

export function stat(player: Player, key: Stat) {
  const value = player[key]
  // Les anciennes fiches SQLite n’ont pas toujours de marqueur de disponibilité.
  if (player.stats_available != null && !player.stats_available) return null
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

export function performance(player: Player, per90: boolean) {
  const goals = stat(player, 'goals')
  const assists = stat(player, 'assists')
  const minutes = stat(player, 'minutes_played')

  function rate(value: number | null) {
    if (!per90 || value === null) return value
    return minutes ? (value * 90) / minutes : null
  }

  return {
    goals: rate(goals),
    assists: rate(assists),
    contributions: rate(goals === null || assists === null ? null : goals + assists),
    yellow: rate(stat(player, 'yellow_cards')),
    red: rate(stat(player, 'red_cards')),
  }
}

const totals = new Intl.NumberFormat('fr-FR')
const rates = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function displayStat(value: number | null, per90 = false) {
  if (value === null) return MISSING
  return (per90 ? rates : totals).format(value)
}

export function samePlayer(a: Player, b: Player) {
  if (a.id != null && b.id != null) return a.id === b.id
  return normalize(a.name) === normalize(b.name)
}

export function positionOf(player: Player) {
  return player.position || player.position_tm || player.position_fbref
}

export function sourceLabel(source?: string | null) {
  switch (source?.trim().toLowerCase()) {
    case 'transfermarkt':
    case 'transfermarkt_ceapi': return 'Transfermarkt'
    case 'fbref': return 'FBref'
    default: return source?.trim() || 'Source non précisée'
  }
}
