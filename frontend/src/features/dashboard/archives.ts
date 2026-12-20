import type { Player } from '../../types/player'
import { normalize } from '../../utils/profile.ts'
import type { AdvancedStats, MetricKey } from './advanced.ts'

const repository = 'm-mahadi/top5-football-dataset'
const release = '8940299c2c56c2c0932d3caf292336f5e1689893'
const base = 'https://raw.githubusercontent.com/' + repository + '/' + release + '/data/clean/'
export const clubSource = 'https://github.com/' + repository + '/tree/' + release + '/data/clean'
export const cupSource = 'https://github.com/Alamyy/Worldcup26'

type Values = AdvancedStats['metrics']
type RecordRow = { name: string, team: string, metrics: Values }
export const groups = { GK: 'Gardiens', DF: 'Défenseurs', MF: 'Milieux', FW: 'Attaquants' }
type Group = keyof typeof groups
export type Archive = { id: string, name: string, stats: AdvancedStats, group?: Group }
export type Candidate = { data: AdvancedStats, confirm: boolean }
export const archiveOptions = { staleTime: Infinity, gcTime: 30 * 60_000, retry: false }

const columns = {
  appearances: 'appearances', minutes_played: 'minutesPlayed', goals: 'goals', assists: 'assists',
  shots: 'totalShots', shots_on_target: 'shotsOnTarget', xg: 'expectedGoals', xa: 'expectedAssists',
  key_passes: 'keyPasses', big_chances_created: 'bigChancesCreated',
  passes_completed: 'accuratePasses', passes_attempted: 'totalPasses',
  passes_final_third: 'accurateFinalThirdPasses', long_balls_completed: 'accurateLongBalls',
  crosses_completed: 'accurateCrosses', dribbles_completed: 'successfulDribbles',
  dribbles_attempted: 'totalContest', touches: 'touches', possession_lost: 'possessionLost',
  recoveries: 'ballRecovery', tackles_won: 'tacklesWon', interceptions: 'interceptions',
  clearances: 'clearances', blocks: 'outfielderBlocks', duels_won: 'totalDuelsWon',
  aerials_won: 'aerialDuelsWon', fouls_won: 'wasFouled', offsides: 'offsides',
  saves: 'saves', goals_conceded: 'goalsConceded', clean_sheets: 'cleanSheet',
} satisfies Partial<Record<MetricKey, string>>

// Fichiers figés, sans champs entre guillemets. Refuser un format inconnu au lieu de décaler les colonnes.
function table(csv: string, required: string[]) {
  const [header, ...lines] = csv.trim().split(/\r?\n/)
  const names = header.split(',')
  if (csv.includes('"') || !lines.length || required.some(key => !names.includes(key))) {
    throw new Error('Format d’archive inconnu.')
  }
  const indexes = new Map(names.map((key, index) => [key, index]))
  const rows = lines.map(line => line.split(',')).filter(row => row.length === names.length)
  return { rows, read: (row: string[], key: string) => row[indexes.get(key) ?? -1] ?? '' }
}

const clubAliases: Record<string, string> = {
  'bayern munchen': 'bayern munich', 'bayern': 'bayern munich', 'man united': 'manchester utd',
  'manchester united': 'manchester utd', 'brighton hove albion': 'brighton',
  'nottingham forest': 'nottingham', 'paris saint germain': 'psg', 'newcastle united': 'newcastle',
  'tottenham hotspur': 'tottenham', 'west ham united': 'west ham', wolverhampton: 'wolves',
  'olympique lyonnais': 'lyon', 'olympique de marseille': 'marseille', 'stade rennais': 'rennes',
  'stade brestois': 'brest', 'stade de reims': 'reims', 'borussia dortmund': 'dortmund',
  'eintracht frankfurt': 'frankfurt', 'bayer 04 leverkusen': 'leverkusen', 'borussia m gladbach': 'gladbach',
}

function clubKey(team?: string | null) {
  const name = normalize(team).replace(/^(?:ac|as|fc|rc|sc|ssc|tsg|vfb|vfl|sv|ud|deportivo) | (?:fc|ud|af)$/g, '')
  return Object.prototype.hasOwnProperty.call(clubAliases, name) ? clubAliases[name] : name
}

function numeric(value: string) {
  return /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)) ? Number(value) : null
}

function possessions(csv: string) {
  const map = new Map<string, number | null>()
  if (!csv) return map
  const { rows, read } = table(csv, ['league', 'season', 'team', 'poss'])
  for (const row of rows) {
    const key = [read(row, 'league'), read(row, 'season'), clubKey(read(row, 'team'))].join('|')
    const pct = numeric(read(row, 'poss'))
    map.set(key, map.has(key) || pct === null || pct > 100 ? null : pct)
  }
  return map
}

// La source des postes n’a pas les identifiants Sofascore. Refuser les jointures ambiguës.
function roleIndex(csv: string) {
  const index = new Map<string, Group | undefined>()
  if (!csv.startsWith('league,season,team,player,nation,pos,')) return index
  for (const line of csv.split(/\r?\n/).slice(1)) {
    const match = /^([^",]+),(\d{4}),([^",]+),([^",]+),[^",]*,("[A-Z]{2}(?:,[A-Z]{2})+"|[A-Z]{2}),/.exec(line)
    if (!match) continue
    const [, league, season, team, player, positions] = match
    const key = [league, season, clubKey(team), normalize(player)].join('|')
    const group = positions.replace('"', '').slice(0, 2) as Group
    index.set(key, index.has(key) || !Object.prototype.hasOwnProperty.call(groups, group) ? undefined : group)
  }
  return index
}

export function parseClubs(csv: string, teams: string, positions = ''): Archive[] {
  const { rows, read } = table(csv, ['league', 'season', 'team', 'player', 'player_id', 'minutesPlayed'])
  const possession = possessions(teams)
  const roles = roleIndex(positions)
  const seen = new Map<string, Archive>()
  const result: Archive[] = []
  for (const row of rows) {
    const field = (key: string) => read(row, key)
    const season = field('season')
    const name = normalize(field('player'))
    const team = field('team')
    const league = field('league')
    if (!name || !team || !league || !field('player_id') || !['2425', '2526'].includes(season)) continue
    const values: Values = {}
    for (const [key, column] of Object.entries(columns)) {
      const n = numeric(field(column))
      if (n !== null) values[key as MetricKey] = n
    }
    const lost = numeric(field('duelLost'))
    const aerialLost = numeric(field('aerialLost'))
    if (values.duels_won != null && lost !== null) values.duels_total = values.duels_won + lost
    if (values.aerials_won != null && aerialLost !== null) values.aerials_total = values.aerials_won + aerialLost
    if (numeric(field('totalCross'))) values.successful_crosses_rate = numeric(field('accurateCrossesPercentage'))
    values.team_possession = possession.get([league, season, clubKey(team)].join('|'))
    const key = [league, season, clubKey(team), name].join('|')
    const rowData = { name, id: field('player_id'), group: roles.get(key), stats: {
      source: 'Sofascore · m-mahadi' + (values.team_possession != null ? ' · FBref (équipe)' : ''),
      source_url: clubSource, team, competition: league.replace(/^[A-Z]{3}-/, ''),
      season: season === '2526' ? '2025/26' : '2024/25', metrics: values,
    } }
    const duplicate = seen.get(key)
    if (duplicate) duplicate.group = rowData.group = undefined
    seen.set(key, rowData)
    result.push(rowData)
  }
  return result
}

async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(14000), credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!response.ok) throw new Error('Archive indisponible.')
  return response
}

export async function loadClubs() {
  const [players, teams, positions] = await Promise.all([
    download(base + 'sofascore_player_seasons.csv').then(r => r.text()),
    download(base + 'teams/standard.csv').then(r => r.text()).catch(() => ''),
    download(base + 'players/standard.csv').then(r => r.text()).catch(() => ''),
  ])
  return parseClubs(players, teams, positions)
}

export async function loadCup(): Promise<Archive[]> {
  const rows: RecordRow[] = await (await download('/data/worldcup26.json')).json()
  return rows.map(({name, team, metrics}) => ({
    name: normalize(name), id: team + ':' + name,
    stats: { team, metrics, competition: 'Coupe du monde', season: '2026',
      source: 'FIFA Training Centre · Hesham El Alamy (CC BY 4.0)', source_url: cupSource },
  }))
}

export function candidates(records: Archive[], player: Player): Candidate[] {
  const name = normalize(player.name)
  const matched = records.filter(r => r.name === name)
  const unique = new Set(matched.map(r => r.id)).size === 1
  const club = clubKey(player.current_club)
  const country = normalize(player.nationality)
  const keeper = /\b(?:goalkeeper|gardien|gk)\b/.test(normalize(player.position || player.position_tm || player.position_fbref))
  return matched.map(({stats}) => {
    const national = stats.source_url === cupSource
    const verified = national ? country && country === normalize(stats.team) : club && club === clubKey(stats.team)
    const metrics = {...stats.metrics}
    // Les colonnes de gardien sont aussi remplies de zéros pour les joueurs de champ.
    if (!keeper && !metrics.saves) {
      delete metrics.saves
      delete metrics.clean_sheets
      delete metrics.goals_conceded
    }
    return { data: {...stats, metrics}, confirm: !unique || !verified }
  }).sort((a, b) => b.data.season.localeCompare(a.data.season, 'fr', { numeric: true }))
}

// Exclure les correspondances à confirmer et les changements de club ambigus du classement.
export function seasonRows(records: Archive[], players: Player[], season: string) {
  const index = new Map<string, Archive[]>()
  for (const record of records) {
    if (record.stats.season !== season) continue
    const bucket = index.get(record.name) ?? []
    bucket.push(record)
    index.set(record.name, bucket)
  }
  return players.flatMap(player => {
    const matched = candidates(index.get(normalize(player.name)) ?? [], player).filter(c => !c.confirm)
    return matched.length === 1 ? [{ player, stats: matched[0].data }] : []
  })
}
