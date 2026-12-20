import assert from 'node:assert/strict'
import { test } from 'node:test'
import { performanceFor } from '../src/features/dashboard/performance.ts'
import { getPlayerNote, noteKey, savePlayerNote, transfermarktProfile } from '../src/features/dashboard/notes.ts'

test('Une valeur manquante ou invalidée ne crée ni zéro ni graphique', () => {
  assert.equal(performanceFor({ stats_available: false, goals: 0, assists: 0 }), null)
  assert.equal(performanceFor({ stats_available: true, goals: -3, appearances: null }), null)
  const data = performanceFor({ goals: 0, assists: null, minutes_played: 0 })
  assert.equal(data.goals, 0)
  assert.equal(data.contributions, null)
  assert.equal(data.goalShare, null)
  assert.equal(data.canNormalize, false)
})

test('Le partage des contributions nécessite deux totaux et un dénominateur positif', () => {
  assert.equal(performanceFor({ goals: 0, assists: 0 }).goalShare, null)
  assert.equal(performanceFor({ goals: 0, assists: 1 }).goalShare, 0)
  const data = performanceFor({ goals: 3, assists: 1, minutes_played: 360 })
  assert.equal(data.goalShare, 0.75)
  assert.equal(data.canNormalize, true)
})

test('Une source de profil ne peut pas rediriger vers un domaine tiers', () => {
  for (const url of ['javascript:alert(1)', 'https://transfermarkt.com.example.org/spieler/2', 'https://transfermarkt.com@site.invalid/spieler/21']) {
    assert.equal(transfermarktProfile(url), null)
  }
})

test('Les observations restent isolées par joueur et peuvent être effacées', () => {
  const values = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) },
  })
  const player = { id: 5, name: 'Sala', source_transfermarkt: 'https://www.transfermarkt.com/sala/profil/spieler/12' }
  const key = noteKey(player)
  assert.equal(savePlayerNote(key, 'À revoir'), true)
  assert.equal(getPlayerNote({ ...player, id: 18 }), 'À revoir')
  assert.equal(getPlayerNote({ id: 5, name: 'Homonyme' }), '')
  assert.equal(savePlayerNote(key, ''), true)
  assert.equal(values.size, 0)
  Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('Accès bloqué') } })
  assert.equal(savePlayerNote(key, 'Essai'), false)
  assert.equal(getPlayerNote(player), '')
})
