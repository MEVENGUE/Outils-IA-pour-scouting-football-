import { test } from 'node:test'
import assert from 'node:assert/strict'
import { displayStat, performance, samePlayer, stat } from '../src/features/compare/metrics.ts'
import { asCsv } from '../src/features/watchlist/csv.ts'

test('Un zéro vérifié est conservé, une valeur indisponible ne devient pas un zéro', () => {
  const player = { stats_available: true, goals: 0, assists: null }
  assert.equal(displayStat(stat(player, 'goals')), '0')
  assert.equal(displayStat(performance(player, false).contributions), 'N/D')
  assert.equal(stat({ ...player, stats_available: false }, 'goals'), null)
  for (const goals of [NaN, Infinity, -1, 0.9, '0', undefined]) {
    assert.equal(stat({ goals }, 'goals'), null)
  }
})

test('La normalisation exige des minutes positives et préserve les métriques partielles', () => {
  const player = { goals: 3, assists: 2, minutes_played: 180, yellow_cards: 0 }
  assert.deepEqual(performance(player, true), {
    goals: 1.5, assists: 1, contributions: 2.5, yellow: 0, red: null,
  })
  assert.equal(performance({ ...player, minutes_played: 0 }, true).goals, null)
  assert.equal(performance({ ...player, assists: null }, true).contributions, null)
  assert.equal(displayStat(1.5, true), '1,50')
})

test('Les doublons sont reconnus sans confondre deux homonymes identifiés', () => {
  assert.equal(samePlayer({ id: 8, name: 'Mbappé' }, { id: 8, name: 'Kylian Mbappé' }), true)
  assert.equal(samePlayer({ id: 1, name: 'Silva' }, { id: 2, name: 'Silva' }), false)
  assert.equal(samePlayer({ name: 'Jean-Éric' }, { name: ' jean eric ' }), true)
})

test('Le CSV échappe les guillemets, neutralise les formules et préserve les champs vides', () => {
  const csv = asCsv([['Club; "A"', null, 0], ['  =10+1', '+1', '@test', '-1', '\t=1']])
  assert.equal(csv, '\ufeff"Club; ""A""";"";"0"\r\n"\'  =10+1";"\'+1";"\'@test";"\'-1";"\'\t=1"')
})
