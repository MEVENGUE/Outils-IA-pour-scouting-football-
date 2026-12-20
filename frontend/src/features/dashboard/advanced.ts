import { normalize } from '../../utils/profile.ts'
import { MISSING } from '../../utils/typography.ts'
import { displayStat } from '../compare/metrics.ts'

type Metric = { label: string, group: string, unit: 'count' | 'decimal' | 'percent' | 'minutes' }

export const metrics = {
  appearances: { label: 'Matchs joués', group: 'Temps de jeu', unit: 'count' },
  minutes_played: { label: 'Minutes jouées', group: 'Temps de jeu', unit: 'minutes' },
  goals: { label: 'Buts', group: 'Finition', unit: 'count' },
  xg: { label: 'Buts attendus (xG)', group: 'Finition', unit: 'decimal' },
  shots: { label: 'Tirs', group: 'Finition', unit: 'count' },
  shots_on_target: { label: 'Tirs cadrés', group: 'Finition', unit: 'count' },
  touches_box: { label: 'Ballons touchés dans la surface adverse', group: 'Finition', unit: 'count' },
  offsides: { label: 'Hors-jeu', group: 'Finition', unit: 'count' },
  assists: { label: 'Passes décisives', group: 'Création', unit: 'count' },
  xa: { label: 'Passes décisives attendues (xA)', group: 'Création', unit: 'decimal' },
  key_passes: { label: 'Passes clés', group: 'Création', unit: 'count' },
  chances_created: { label: 'Occasions créées', group: 'Création', unit: 'count' },
  big_chances_created: { label: 'Grosses occasions créées', group: 'Création', unit: 'count' },
  passes_attempted: { label: 'Passes tentées', group: 'Passes', unit: 'count' },
  passes_completed: { label: 'Passes réussies', group: 'Passes', unit: 'count' },
  pass_accuracy: { label: 'Précision des passes', group: 'Passes', unit: 'percent' },
  progressive_passes: { label: 'Passes progressives', group: 'Passes', unit: 'count' },
  passes_final_third: { label: 'Passes réussies dans le dernier tiers', group: 'Passes', unit: 'count' },
  crosses_completed: { label: 'Centres réussis', group: 'Passes', unit: 'count' },
  successful_crosses_rate: { label: 'Précision des centres', group: 'Passes', unit: 'percent' },
  long_balls_completed: { label: 'Passes longues réussies', group: 'Passes', unit: 'count' },
  touches: { label: 'Ballons touchés', group: 'Conduite et possession', unit: 'count' },
  progressive_carries: { label: 'Conduites progressives', group: 'Conduite et possession', unit: 'count' },
  line_breaks_completed: { label: 'Franchissements de ligne réussis', group: 'Conduite et possession', unit: 'count' },
  dribbles_attempted: { label: 'Dribbles tentés', group: 'Conduite et possession', unit: 'count' },
  dribbles_completed: { label: 'Dribbles réussis', group: 'Conduite et possession', unit: 'count' },
  dribble_success: { label: 'Taux de réussite des dribbles', group: 'Conduite et possession', unit: 'percent' },
  possession_lost: { label: 'Ballons perdus', group: 'Conduite et possession', unit: 'count' },
  fouls_won: { label: 'Fautes obtenues', group: 'Duels', unit: 'count' },
  duels_total: { label: 'Duels disputés', group: 'Duels', unit: 'count' },
  duels_won: { label: 'Duels gagnés', group: 'Duels', unit: 'count' },
  physical_duels_won: { label: 'Duels physiques gagnés', group: 'Duels', unit: 'count' },
  duel_success: { label: 'Taux de duels gagnés', group: 'Duels', unit: 'percent' },
  aerials_total: { label: 'Duels aériens disputés', group: 'Duels', unit: 'count' },
  aerials_won: { label: 'Duels aériens gagnés', group: 'Duels', unit: 'count' },
  aerial_success: { label: 'Taux de duels aériens gagnés', group: 'Duels', unit: 'percent' },
  recoveries: { label: 'Ballons récupérés', group: 'Défense', unit: 'count' },
  tackles_won: { label: 'Tacles gagnés', group: 'Défense', unit: 'count' },
  interceptions: { label: 'Interceptions', group: 'Défense', unit: 'count' },
  clearances: { label: 'Dégagements', group: 'Défense', unit: 'count' },
  blocks: { label: 'Contres', group: 'Défense', unit: 'count' },
  saves: { label: 'Arrêts', group: 'Gardien', unit: 'count' },
  save_percentage: { label: 'Taux d’arrêts', group: 'Gardien', unit: 'percent' },
  goals_conceded: { label: 'Buts encaissés', group: 'Gardien', unit: 'count' },
  clean_sheets: { label: 'Matchs sans but encaissé', group: 'Gardien', unit: 'count' },
  team_possession: { label: 'Possession de l’équipe', group: 'Équipe', unit: 'percent' },
} satisfies Record<string, Metric>

export type MetricKey = keyof typeof metrics

export type AdvancedStats = {
  source: string
  source_url: string
  season: string
  competition: string
  team?: string
  metrics: Partial<Record<MetricKey, number | null>>
}

type Role = { label: string, priorities: MetricKey[], focus: string }

export function roleFor(position?: string | null): Role {
  const role = normalize(position?.split(/[,/;|]/)[0]).replace('milieu de terrain', 'milieu')
  if (/\b(goalkeeper|keeper|gardien|gardienne|gk|gb)\b/.test(role)) return {
    label: 'Gardien',
    priorities: ['save_percentage', 'saves', 'goals_conceded', 'clean_sheets', 'pass_accuracy', 'long_balls_completed'],
    focus: 'Sur les centres, observer la position de départ et le choix entre capter et repousser le ballon.',
  }
  if (/\b(wing ?back|full ?back|(?:left|right) back|lateral|laterale|piston|(?:arriere|defenseur) (?:gauche|droit)|lb|rb|lwb|rwb|dg|dd)\b/.test(role)) return {
    label: 'Latéral',
    priorities: ['duel_success', 'tackles_won', 'progressive_carries', 'crosses_completed', 'successful_crosses_rate', 'xa'],
    focus: 'Après une montée, vérifier le repli à la perte du ballon et la couverture du second poteau.',
  }
  if (/\b(cent(?:re|er) ?(?:back|half)|central defender|defenseur central|defenseure centrale|defense centrale|stoppeur|libero|cb|lcb|rcb|dc)\b/.test(role)) return {
    label: 'Défenseur central',
    priorities: ['aerial_success', 'duel_success', 'interceptions', 'clearances', 'blocks', 'progressive_passes'],
    focus: 'Sur une passe dans le dos de la ligne, vérifier la prise d’information et la couverture du partenaire.',
  }
  if (/\b(defensive midfield(?:er)?|holding midfield(?:er)?|milieu defensif|sentinelle|recuperateur|mdc|dm|cdm)\b/.test(role)) return {
    label: 'Milieu défensif',
    priorities: ['recoveries', 'interceptions', 'duel_success', 'pass_accuracy', 'progressive_passes', 'possession_lost'],
    focus: 'À la perte du ballon, observer la fermeture de l’axe et le choix du joueur à suivre entre les lignes.',
  }
  if (/\b(attacking midfield(?:er)?|offensive midfield(?:er)?|milieu offensif|meneur de jeu|moc|am|cam)\b/.test(role)) return {
    label: 'Milieu offensif',
    priorities: ['xa', 'key_passes', 'big_chances_created', 'assists', 'progressive_passes', 'xg'],
    focus: 'Entre les lignes, relever les contrôles orientés qui ouvrent une passe vers la surface.',
  }
  if (/\b(winger|wing|ailier|ailiere|(?:wide|left|right) midfield(?:er)?|milieu (?:gauche|droit)|rw|lw|rm|lm|ad|ag)\b/.test(role)) return {
    label: 'Ailier',
    priorities: ['dribble_success', 'progressive_carries', 'touches_box', 'xa', 'chances_created', 'xg'],
    focus: 'Après un dribble réussi, noter si le joueur crée une occasion par un tir, un centre ou une passe en retrait.',
  }
  if (/\b(midfield(?:er)?|milieu|relayeur|box to box|cm|mc|mf)\b/.test(role)) return {
    label: 'Milieu central',
    priorities: ['progressive_passes', 'passes_final_third', 'pass_accuracy', 'recoveries', 'progressive_carries', 'possession_lost'],
    focus: 'À la réception sous pression, observer la prise d’information avant le contrôle et la recherche d’une passe vers l’avant.',
  }
  if (/\b(striker|forward|attacker|attaquant|attaquante|avant centre|buteur|buteuse|pointe|st|cf|fw|ac|bu)\b/.test(role)) return {
    label: 'Avant-centre',
    priorities: ['goals', 'xg', 'shots', 'shots_on_target', 'touches_box', 'offsides'],
    focus: 'Sur les centres, comparer le départ de l’appel au geste du passeur et repérer les démarquages dans la surface.',
  }
  if (/\b(defender|defenseur|defenseure|df)\b/.test(role)) return {
    label: 'Défenseur',
    priorities: ['duel_success', 'interceptions', 'recoveries', 'tackles_won', 'pass_accuracy'],
    focus: 'Face au porteur, observer quand le défenseur intervient et quand il temporise pour attendre le soutien.',
  }
  return {
    label: 'Profil général',
    priorities: ['minutes_played', 'touches', 'pass_accuracy', 'duel_success', 'goals', 'assists'],
    focus: 'Sur plusieurs séquences avec et sans ballon, repérer la zone occupée et les déplacements à la récupération.',
  }
}

// Seuls les taux avec les deux décomptes de même périmètre peuvent être reconstitués.
export const ratios: Partial<Record<MetricKey, [MetricKey, MetricKey]>> = {
  pass_accuracy: ['passes_completed', 'passes_attempted'],
  duel_success: ['duels_won', 'duels_total'],
  aerial_success: ['aerials_won', 'aerials_total'],
  dribble_success: ['dribbles_completed', 'dribbles_attempted'],
}

export const totals: Partial<Record<MetricKey, MetricKey>> = {
  ...Object.fromEntries(Object.values(ratios)),
  shots_on_target: 'shots',
  clean_sheets: 'appearances',
  touches_box: 'touches',
  big_chances_created: 'chances_created',
}

function raw(stats: AdvancedStats, key: MetricKey): number | null {
  const value = stats.metrics[key]
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null
  const { unit } = metrics[key]
  if (unit === 'percent' && value > 100) return null
  if ((unit === 'count' || unit === 'minutes') && !Number.isSafeInteger(value)) return null
  return value
}

function canNormalize(key: MetricKey) {
  return metrics[key].unit !== 'percent' && key !== 'minutes_played' && key !== 'appearances' && key !== 'clean_sheets'
}

export function metricValue(stats: AdvancedStats, key: MetricKey, per90 = false): number | null {
  const pair = ratios[key]
  if (pair && stats.metrics[key] == null) {
    const successes = raw(stats, pair[0])
    const attempts = raw(stats, pair[1])
    if (successes === null || !attempts || successes > attempts) return null
    return successes * 100 / attempts
  }
  const value = raw(stats, key)
  if (value === null) return null
  const totalKey = totals[key]
  const total = totalKey && raw(stats, totalKey)
  if (total != null && value > total) return null
  if (!per90 || !canNormalize(key)) return value
  const minutes = raw(stats, 'minutes_played')
  if (!minutes) return null
  const normalized = value * 90 / minutes
  return Number.isFinite(normalized) ? normalized : null
}

const percentage = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

export function metricText(stats: AdvancedStats, key: MetricKey, per90 = false): string {
  const value = metricValue(stats, key, per90)
  if (value === null) return MISSING
  const { unit } = metrics[key]
  if (unit === 'percent') return percentage.format(value) + ' %'
  if (unit === 'minutes') return displayStat(value) + ' min'
  return displayStat(value, unit === 'decimal' || (per90 && canNormalize(key)))
}
