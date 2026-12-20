import type { Player } from '../../types/player'

export function transfermarktProfile(url?: string | null) {
  if (!url) return null
  try {
    const source = new URL(url)
    if (source.protocol !== 'https:' || !/^(?:www\.)?transfermarkt\.(?:com|fr|de|co\.uk)$/.test(source.hostname)) return null
    if (source.username || source.password || source.port) return null
    const id = source.pathname.match(/\/spieler\/(\d+)(?:\/|$)/)?.[1]
    return id ? { id, href: source.href } : null
  } catch {
    return null
  }
}

// Prefer a stable source ID, since a local database can be re-created.
export function noteKey(player: Player) {
  const profile = transfermarktProfile(player.source_transfermarkt)
  if (profile) return 'xscout-note:tm:' + profile.id
  if (player.id == null) return null
  return 'xscout-note:local:' + player.id + ':' + player.name.trim().toLowerCase()
}

export function getPlayerNote(player: Player) {
  const key = noteKey(player)
  if (!key) return ''
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

export function savePlayerNote(key: string, value: string) {
  try {
    if (value.trim()) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}
