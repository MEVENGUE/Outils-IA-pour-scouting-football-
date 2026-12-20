import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseClubs, candidates, seasonRows} from '../src/features/dashboard/archives.ts'
import {metricText, roleFor, metricValue} from '../src/features/dashboard/advanced.ts'
import {currentStats, groundedAnalysis, priorityKeys, seasonMessages, seasonReport, positions} from '../src/features/dashboard/seasonReport.ts'
import {makeReportPdf} from '../src/features/reports/pdf.ts'

const header = 'league,season,team,player,player_id,minutesPlayed,goals,assists,accuratePasses,totalPasses,totalDuelsWon,duelLost,aerialDuelsWon,aerialLost,saves,cleanSheet'
const row = 'ENG-Premier League,2526,Arsenal,Léo Test,23,180,0,,24,30,7,3,1,3,0,1'
const teams = 'league,season,team,poss\nENG-Premier League,2425,Arsenal,14.3\nENG-Premier League,2526,Arsenal,51.5'
const archive = parseClubs([header, row].join('\n'), teams)
const player = {name:'Leo Test', current_club:'Arsenal', position:'Right Winger'}
const [choice] = candidates(archive, player)

test('Les chiffres individuels restent liés à la bonne saison et à la bonne équipe', () => {
  assert.equal(choice.confirm, false)
  assert.equal(choice.data.season, '2025/26')
  assert.equal(metricText(choice.data, 'team_possession'), '51,5 %')
  assert.equal(metricText(choice.data, 'goals'), '0')
  assert.equal(metricText(choice.data, 'assists'), 'N/D')
  assert.equal(metricValue(choice.data, 'duels_total'), 10)
  assert.equal(metricValue(choice.data, 'duel_success', true), 70)
  assert.equal(metricValue(choice.data, 'passes_completed', true), 12)
  assert.equal(metricValue(choice.data, 'pass_accuracy'), 80)
  assert.equal(metricValue(choice.data, 'aerial_success'), 25)
  assert.equal(metricValue(choice.data, 'saves'), null)
  assert.equal(metricValue(candidates(archive, {...player, position:'Goalkeeper'})[0].data, 'saves'), 0)
  assert.equal(metricValue(parseClubs([header, row].join('\n'), '')[0].stats, 'team_possession'), null)
})

test('Un transfert ou un homonyme requiert une confirmation, pas de rapprochement par nom partiel', () => {
  assert.equal(seasonRows(archive, [player], '2024/25').length, 0)
  assert.equal(seasonRows(archive, [player, {...player,current_club:'Lille'}], '2025/26').length, 1)
  assert.equal(seasonRows([...archive,...archive], [player], '2025/26').length, 0)
  assert.equal(candidates(archive, {...player, current_club:'Lille'})[0].confirm, true)
  assert.equal(candidates(archive, {...player, name:'Test'}).length, 0)
  const duplicates = candidates([...archive, {...archive[0], id:'99'}], player)
  assert.ok(duplicates.every(c => c.confirm))
  assert.throws(() => parseClubs('<html>Erreur</html>', teams))
})

test('Le rapport de poste ne mélange ni les saisons, ni les notes, ni les anciennes analyses', () => {
  const other = currentStats({...player, stats_available:true, goals:9, stats_source:'Wikipedia · Premier League', stats_season:'2026/27'})
  assert.equal(other.metrics.goals, 9)
  assert.equal(other.metrics.duels_won, undefined)
  assert.equal(currentStats({...player, goals:7, stats_available:false}), null)
  const messages = seasonMessages(player.name, choice.data, 'Milieu défensif')
  const facts = JSON.parse(messages[1].content)
  assert.equal(facts.periode, '2025/26')
  assert.equal(facts.totaux_et_taux.Buts, 0)
  assert.equal(facts.totaux_et_taux['Passes décisives'], undefined)
  assert.equal(facts.par_90_min['Passes réussies'], 12)
  assert.equal(facts.par_90_min['Possession de l’équipe'], undefined)
  assert.ok(facts.indicateurs_prioritaires.includes('Interceptions'))
  assert.ok(!JSON.stringify(messages).includes('2026/27'))
  for (const role of positions) assert.equal(roleFor(role).label,role)
  assert.ok(priorityKeys(choice.data, 'Milieu défensif').includes('duel_success'))
})

test('Les données de sélection excluent les passes décisives et les minutes inconnues', () => {
  const cup = JSON.parse(readFileSync(new URL('../public/data/worldcup26.json',import.meta.url)))
  assert.equal(cup.length,1039)
  for(const entry of cup) {
    assert.equal(entry.metrics.assists,undefined)
    assert.equal(entry.metrics.minutes_played,undefined)
    assert.equal(metricValue(entry, 'passes_completed',true),null)
    assert.ok(Object.keys(entry.metrics).every(k => metricValue(entry,k) !== null))
  }
})

test('Les nombres et les unités restent calculés localement, même si le modèle se trompe', () => {
  const ok = {code:'passes_completed',lecture:'Relance courte à étudier.',a_verifier:'Vérifier la pression adverse.'}
  const invalid = [
    {...ok,code:'assists'}, {...ok,code:'inconnu'}, {...ok,lecture:'Douze passes par match.'},
    {...ok,lecture:'Réussit 92 % de ses passes.'},
  ]
  const result = groundedAnalysis(choice.data, JSON.stringify({observations:[...invalid,ok,ok]}))
  assert.equal(result.split('\n\n')[0],'Passes réussies : 24 (12,00 par 90 min)\nRelance courte à étudier.\nÀ observer · Vérifier la pression adverse.')
  assert.match(result,/Moins de cinq matchs/)
  assert.throws(() => groundedAnalysis(choice.data, JSON.stringify({observations:invalid})))
  assert.throws(() => groundedAnalysis(choice.data, 'Texte non vérifiable'))
})

test('Le PDF par poste cite le périmètre, les passes, les duels et le contexte collectif', async () => {
  const report = seasonReport(choice.data, 'Ailier', 'Premier contrôle à observer.')
  assert.match(report,/Premier League · 2025\/26 · Arsenal/)
  assert.match(report,/Passes réussies : 24 \(12,00 par 90 min\)/)
  assert.match(report,/Duels gagnés : 7/)
  assert.match(report,/Possession de l’équipe : 51,5 %/)
  assert.doesNotMatch(report,/Passes décisives : 0/)
  const pdf = await makeReportPdf(player.name,report)
  assert.equal(pdf.getNumberOfPages(), 2)
  assert.ok(pdf.output().includes('Premier contr'))
})
