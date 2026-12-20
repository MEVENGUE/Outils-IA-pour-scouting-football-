import type { Player } from '../types/player'
import { fieldText, MISSING } from './typography.ts'

const euro = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

export function parseValue(value?: string | null): number | null {
  const match = value?.replace(/\s/g, '').match(/^€?(\d+(?:[.,]\d+)?)(bn|m|k|mio|mrd)?€?$/i)
  if (!match || (!value?.includes('€') && match[2])) return null
  const factor: Record<string, number> = { bn: 1e9, mrd: 1e9, m: 1e6, mio: 1e6, k: 1e3 }
  const amount = Number(match[1].replace(',', '.')) * (factor[match[2]?.toLowerCase()] ?? 1)
  return Number.isFinite(amount) ? Math.round(amount) : null
}

export function formatValue(value?: string | null) {
  const amount = parseValue(value)
  if (amount === null) return fieldText(value)
  if (amount >= 1e6) return euro.format(amount / 1e6) + ' M€'
  if (amount >= 1e3) return euro.format(amount / 1e3) + ' k€'
  return euro.format(amount) + ' €'
}

const countries: Record<string, string> = {
  Spain: 'Espagne', England: 'Angleterre', Egypt: 'Égypte', Colombia: 'Colombie',
  Germany: 'Allemagne', Italy: 'Italie', Brazil: 'Brésil', Argentina: 'Argentine',
  Netherlands: 'Pays-Bas', Belgium: 'Belgique', Norway: 'Norvège', Croatia: 'Croatie',
  Morocco: 'Maroc', Senegal: 'Sénégal', 'United Kingdom': 'Royaume-Uni', 'United States': 'États-Unis',
}

export function countryName(country?: string | null) {
  const label = fieldText(country)
  return label === 'Unknown' ? MISSING : countries[label] ?? label
}

const positions: Record<string, string> = {
  'Centre-Forward': 'Avant-centre', 'Left Winger': 'Ailier gauche', 'Right Winger': 'Ailier droit',
  'Attacking Midfield': 'Milieu offensif', 'Central Midfield': 'Milieu central',
  'Defensive Midfield': 'Milieu défensif', 'Centre-Back': 'Défenseur central',
  'Right-Back': 'Latéral droit', 'Left-Back': 'Latéral gauche', Goalkeeper: 'Gardien',
  Forward: 'Attaquant', 'Right winger': 'Ailier droit', 'Left winger': 'Ailier gauche',
  Attacker: 'Attaquant', Defender: 'Défenseur', Midfielder: 'Milieu',
}

export function positionName(player: Player) {
  const pos = player.position || player.position_tm || player.position_fbref
  const label = fieldText(pos?.split(' - ').pop())
  return positions[label] ?? label
}

export function formatDate(date?: string | null) {
  if (!date) return MISSING
  const value = new Date(date.slice(0, 10))
  return Number.isNaN(value.valueOf()) ? MISSING :
    value.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function normalize(value?: string | null) {
  return (value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

export function matchesPlayer(player: Player, query: string) {
  const text = normalize([player.name, player.current_club, player.nationality,
    countryName(player.nationality), player.position, positionName(player)].filter(v => v !== MISSING).join(' '))
  return normalize(query).split(' ').every(word => text.includes(word))
}
