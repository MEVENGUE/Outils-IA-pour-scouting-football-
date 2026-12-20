import assert from 'node:assert/strict'
import { test } from 'node:test'
import { metricValue, ratios, totals } from '../src/features/dashboard/advanced.ts'
import { checkObservation, observationDraft } from '../src/features/dashboard/observation.ts'

const scope = { season: '2025/26', competition: 'Ligue 1', team: 'Lens' }
const check = values => checkObservation({ ...scope, ...values })

test('La saisie locale conserve les zéros et ignore les cases vides et les champs étrangers', () => {
  const { stats, errors } = check({
    competition: ' Ligue 1 ', goals: '0', saves: '', assists: ' ', xg: '1,25', xa: '0.5',
    team_possession: '57,3', source: 'Autre', source_url: 'https://example.org', unknown: '42',
  })
  assert.deepEqual(errors, {})
  assert.deepEqual(stats, {
    ...scope, source: 'Saisie du recruteur', source_url: '',
    metrics: { goals: 0, xg: 1.25, xa: 0.5, team_possession: 57.3 },
  })
  const draft = observationDraft({ name: 'Lou', current_club: 'Paris' }, stats)
  assert.equal(draft.xg, '1,25')
  assert.equal(draft.goals, '0')
  assert.deepEqual(checkObservation(draft).stats, stats)
})

test('La saisie exige une période, une compétition et une statistique sans reprendre les totaux du profil', () => {
  const draft = observationDraft({ name: 'Lou', current_club: 'Lens', goals: 4, minutes_played: 200 })
  assert.deepEqual(draft, { season: '', competition: '', team: 'Lens' })
  const { errors } = checkObservation(draft)
  assert.ok(errors.season && errors.competition && errors.appearances)
  assert.ok(check({ goals: '1', team: 'a'.repeat(61) }).errors.team)
  const match = check({ season: '10/11/2026', team: '', minutes_played: '30' })
  assert.deepEqual(match.errors, {})
  assert.equal(match.stats.team, undefined)
  assert.equal(observationDraft({ name: 'Lou', current_club: 'Paris' }, match.stats).team, '')
})

test('Les nombres, les bornes et les sous-totaux sont contrôlés', () => {
  for (const [key, value] of Object.entries({
    goals: '1.5', saves: '-1', xa: 'NaN', xg: '1e3', minutes_played: '90000', team_possession: '100,1',
    appearances: '201', successful_crosses_rate: '-1', shots: '1 2', touches: '100001',
  })) {
    assert.ok(check({ [key]: value }).errors[key], key)
  }
  assert.deepEqual(check({ team_possession: '100', save_percentage: '0' }).errors, {})
  assert.ok(check({ appearances: '0', minutes_played: '2' }).errors.minutes_played)
  assert.ok(check({ duels_won: '2', physical_duels_won: '3' }).errors.physical_duels_won)
  assert.ok(check({ saves: '0', save_percentage: '80' }).errors.save_percentage)
  assert.ok(check({ crosses_completed: '3', successful_crosses_rate: '0' }).errors.successful_crosses_rate)
  for (const [key, total] of Object.entries(totals)) {
    assert.ok(check({ [key]: '4', [total]: '3' }).errors[key], key)
    assert.deepEqual(check({ [key]: '3', [total]: '3' }).errors, {})
  }
})

test('Les taux saisis laissent place au calcul dès que les deux volumes sont connus', () => {
  for (const [rate, [won, attempted]] of Object.entries(ratios)) {
    const partial = check({ [rate]: '80', [won]: '1' })
    assert.equal(partial.stats.metrics[rate], 80)
    assert.ok(check({ [rate]: '80', [won]: '0' }).errors[rate])
    const result = check({ [rate]: '80', [won]: '1', [attempted]: '4' })
    assert.deepEqual(result.errors, {})
    assert.ok(result.automatic.has(rate))
    assert.equal(result.stats.metrics[rate], undefined)
    assert.equal(metricValue(result.stats, rate), 25)
    const zero = check({ [rate]: '80', [attempted]: '0' })
    assert.equal(metricValue(zero.stats, rate), null)
  }
})
