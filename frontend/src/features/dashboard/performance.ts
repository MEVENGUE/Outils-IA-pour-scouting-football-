import type { Player } from '../../types/player'
import { performance, stat } from '../compare/metrics.ts'

export function performanceFor(player: Player) {
  const totals = performance(player, false)
  const matches = stat(player, 'appearances')
  const minutes = stat(player, 'minutes_played')
  if ([matches, minutes, ...Object.values(totals)].every(value => value === null)) return null

  return {
    ...totals,
    matches,
    minutes,
    goalShare: totals.contributions && totals.goals !== null ? totals.goals / totals.contributions : null,
    canNormalize: minutes !== null && minutes > 0 && (totals.goals !== null || totals.assists !== null),
  }
}
