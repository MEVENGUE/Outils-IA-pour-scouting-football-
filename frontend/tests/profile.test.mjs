import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesPlayer, parseValue, formatDate, formatValue, countryName, positionName } from '../src/utils/profile.ts'

test('Le filtre reconnaît les accents, les tirets, le club et le pays traduit', () => {
  const p = {name:'Ana-María', current_club:'FC Paris', nationality:'Spain'}
  assert.equal(matchesPlayer(p, 'MARIA ana'), true)
  assert.equal(matchesPlayer(p, 'Paris Espagne'), true)
  assert.equal(matchesPlayer(p, 'Paris Allemagne'), false)
})

test('Les valeurs en euros ne sont pas confondues avec les autres devises', () => {
  assert.equal(parseValue('€40.00m'), 40_000_000)
  assert.equal(parseValue('75 k€'), 75_000)
  assert.equal(parseValue('€1,5m'), 1_500_000)
  assert.equal(parseValue('£30m'), null)
  assert.equal(formatValue(null), 'N/D')
  assert.equal(formatDate('unknown'), 'N/D')
})

test('Les champs manquants ne créent pas de correspondances dans la recherche', () => {
  const player = {name: 'Jean-Pierre', position: '\u2014', nationality: 'Unknown'}
  assert.equal(countryName(player.nationality), 'N/D')
  assert.equal(positionName(player), 'N/D')
  assert.equal(formatValue(' \u2014 '), 'N/D')
  assert.equal(matchesPlayer(player, 'N/D'), false)
})
