import assert from 'node:assert/strict'
import { test } from 'node:test'
import { metrics, metricText, metricValue, roleFor } from '../src/features/dashboard/advanced.ts'

const sample = metrics => ({
  source: 'Test local', source_url: 'https://example.org/stats', season: '2025/26', competition: 'Test', metrics,
})

test('Chaque poste français ou anglais propose des priorités du catalogue et un point à observer', () => {
  const roles = [
    ['Gardien', 'save_percentage', 'Gardien de but', 'Goalkeeper', 'GK'],
    ['Défenseur central', 'aerial_success', 'Défenseur central', 'Defender - Centre-Back', 'CB'],
    ['Latéral', 'crosses_completed', 'Latéral droit', 'Left-Back', 'Right Wing-Back', 'Piston gauche'],
    ['Milieu défensif', 'interceptions', 'Milieu défensif', 'Milieu de terrain défensif', 'Defensive Midfield', 'CDM'],
    ['Milieu central', 'progressive_passes', 'Milieu central', 'Central Midfielder', 'CM'],
    ['Milieu offensif', 'key_passes', 'Milieu offensif', 'Midfield - Attacking Midfield', 'CAM'],
    ['Ailier', 'dribble_success', 'Ailier gauche', 'Attack - Right Winger', 'LW'],
    ['Avant-centre', 'xg', 'Buteur', 'Avant-centre', 'Centre-Forward', 'Striker', 'FW,MF'],
    ['Défenseur', 'tackles_won', 'Défenseur', 'Defender'],
    ['Profil général', 'minutes_played', 'Inconnu', 'N/D', '', null, undefined],
  ]
  for (const [label, expected, ...positions] of roles) {
    for (const position of positions) {
      const { label: actual, priorities, focus } = roleFor(position)
      assert.equal(actual, label, position)
      assert.ok(priorities.includes(expected))
      assert.ok(priorities.length >= 4 && priorities.length <= 7)
      assert.equal(new Set(priorities).size, priorities.length)
      assert.ok(priorities.every(key => Object.hasOwn(metrics, key)))
      assert.ok(focus.trim())
    }
  }
})

test('Une valeur absente reste indisponible et un zéro vérifié reste visible', () => {
  for (const key of Object.keys(metrics)) {
    assert.equal(metricText(sample({}), key), 'N/D')
    assert.equal(metricValue(sample({ [key]: null }), key), null)
    assert.equal(metricValue(sample({ [key]: 0 }), key), 0)
    for (const invalid of [-1, NaN, Infinity, '0', false]) {
      assert.equal(metricValue(sample({ [key]: invalid }), key), null)
    }
  }
  assert.equal(metricText(sample({ goals: 0 }), 'goals'), '0')
  assert.equal(metricValue(sample({ shots: 1.5 }), 'shots'), null)
  assert.equal(metricValue(sample({ touches: Number.MAX_SAFE_INTEGER + 1 }), 'touches'), null)
  assert.equal(metricValue(sample({ team_possession: 100.1 }), 'team_possession'), null)
  assert.equal(metricValue(sample({ team_possession: 100 }), 'team_possession'), 100)
  assert.equal(metricValue(sample({ xg: 1.25 }), 'xg'), 1.25)
})

test('Une partie ne peut excéder le total mais reste lisible quand le total manque', () => {
  for (const [part, total] of [
    ['shots_on_target', 'shots'], ['passes_completed', 'passes_attempted'], ['clean_sheets', 'appearances'],
    ['big_chances_created', 'chances_created'], ['touches_box', 'touches'],
  ]) {
    assert.equal(metricValue(sample({ [part]: 5, [total]: 4 }), part), null)
    assert.equal(metricValue(sample({ [part]: 5 }), part), 5)
  }
})

test('Les taux absents exigent deux décomptes cohérents et un dénominateur positif', () => {
  const pairs = [
    ['pass_accuracy', 'passes_completed', 'passes_attempted'],
    ['duel_success', 'duels_won', 'duels_total'],
    ['aerial_success', 'aerials_won', 'aerials_total'],
    ['dribble_success', 'dribbles_completed', 'dribbles_attempted'],
  ]
  for (const [key, successes, attempts] of pairs) {
    const values = { [successes]: 3, [attempts]: 4 }
    assert.equal(metricValue(sample({ ...values, [key]: null }), key, true), 75)
    assert.equal(metricValue(sample({ ...values, [successes]: 0 }), key), 0)
    assert.equal(metricValue(sample({ ...values, [key]: 0 }), key), 0)
    for (const [won, total] of [[3, 2], [0, 0], [1, null], [null, 2], [1, -3], [0.5, 2], [1, Infinity]]) {
      assert.equal(metricValue(sample({ [successes]: won, [attempts]: total }), key), null)
    }
  }
  const incomplete = sample({ saves: 5, goals_conceded: 1, crosses_completed: 4, physical_duels_won: 5, duels_total: 8 })
  for (const key of ['save_percentage', 'successful_crosses_rate', 'duel_success']) {
    assert.equal(metricText(incomplete, key), 'N/D')
  }
})

test('Le calcul par 90 minutes concerne les volumes individuels et nécessite un temps de jeu valide', () => {
  const values = sample({
    minutes_played: 180, appearances: 3, clean_sheets: 2, saves: 5, goals: 0, xa: 0.8, physical_duels_won: 7,
    line_breaks_completed: 12, team_possession: 54.2, save_percentage: 78, dribble_success: 80,
  })
  for (const key of ['minutes_played', 'appearances', 'clean_sheets', 'team_possession', 'save_percentage', 'dribble_success']) {
    assert.equal(metricValue(values, key, true), values.metrics[key])
  }
  assert.equal(metricValue(values, 'saves', true), 2.5)
  assert.equal(metricValue(values, 'goals', true), 0)
  assert.equal(metricValue(values, 'xa', true), 0.4)
  assert.equal(metricValue(values, 'physical_duels_won', true), 3.5)
  assert.equal(metricValue(values, 'line_breaks_completed', true), 6)
  for (const minutes_played of [undefined, null, 0, -3, 2.5, Infinity, '90']) {
    const data = sample({ minutes_played, goals: 4 })
    assert.equal(metricText(data, 'goals', true), 'N/D')
    assert.equal(metricValue(data, 'goals'), 4)
  }
})

test('Le format français garde les unités et arrondit uniquement lors de l’affichage', () => {
  const data = sample({ minutes_played: 270, appearances: 3, goals: 1, xg: 0.645, duels_won: 5, duels_total: 6 })
  assert.equal(metricValue(data, 'goals', true), 1 / 3)
  assert.equal(metricText(data, 'goals', true), '0,33')
  assert.equal(metricText(data, 'xg'), '0,65')
  assert.equal(metricText(data, 'minutes_played', true), '270 min')
  assert.equal(metricText(data, 'appearances', true), '3')
  assert.equal(metricText(data, 'duel_success', true), '83,3 %')
})
