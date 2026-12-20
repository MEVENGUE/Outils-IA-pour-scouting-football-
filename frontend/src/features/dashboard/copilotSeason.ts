import type { Player } from '../../types/player'
import { period, playerKey, seasonEvidence } from './seasonReport.ts'
import type { AdvancedStats } from './advanced.ts'
import type { Reference } from './benchmarks.ts'
import { clubSource, cupSource } from './archives.ts'

type Context = { key: string, label: string, content: string, source: string }
let current: Context | null = null
const listeners = new Set<() => void>()
const key = (p: Player) => playerKey(p) + '|' + p.updated_at

export function subscribeSeason(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function readSeason(player?: Player | null) {
  return player && current?.key === key(player) ? current : null
}

// Une seule période publique confirmée en mémoire. La saisie privée n’est jamais jointe au chat.
export function shareSeason(player: Player, stats: AdvancedStats | undefined, position: string, reference: Reference | null) {
  const next = stats && [clubSource, cupSource].includes(stats.source_url) ? {
    key: key(player), label: period(stats) + ' · ' + position, source: stats.source,
    content: JSON.stringify(seasonEvidence(player.name, stats, position, reference, player)),
  } : null
  if (current?.key === next?.key && current?.content === next?.content) return
  current = next
  for (const fn of listeners) fn()
}
