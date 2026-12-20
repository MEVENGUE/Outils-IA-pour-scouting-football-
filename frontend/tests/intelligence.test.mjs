import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseClubs, clubSource } from '../src/features/dashboard/archives.ts'
import { benchmarks } from '../src/features/dashboard/benchmarks.ts'
import { seasonMessages, groundedAnalysis } from '../src/features/dashboard/seasonReport.ts'
import { shareSeason, readSeason } from '../src/features/dashboard/copilotSeason.ts'
import { makeSeasonPdf } from '../src/features/reports/seasonPdf.ts'
import { countryLocation } from '../src/utils/countryCoords.ts'
import { groupCountries, homeView, pins } from '../src/features/globe/map.ts'

const player = {name:'Test',id:1,position:'FW',updated_at:'2026',scouting_report:'PRIVATE',notes:'PRIVATE'}
const stats = {source:'Archive',source_url:clubSource,season:'2025/26',competition:'Ligue',team:'Club',
  metrics:{goals:5,passes_completed:80,passes_attempted:100,minutes_played:900,duels_total:29,duels_won:14}}
const current = {name:'test',id:'1',group:'FW',stats}
const prior = {...current,stats:{...stats,season:'2024/25',metrics:{goals:3,minutes_played:900}}}
const peers = Array.from({length:10},(_,i)=>({...current,id:String(i+2),name:'peer'+i,
  stats:{...stats,metrics:{...stats.metrics,goals:i}}}))
const archive = [current,prior,...peers]
const compare = rows=>benchmarks(rows,'Test',stats,'Avant-centre')
test('Postes mixtes, équipe et collisions de noms',()=>{
  const season = 'league,season,team,player,player_id,minutesPlayed\nENG-Premier League,2526,Arsenal,Bukayo Saka,1,950'
  const head = 'league,season,team,player,nation,pos,age'
  const line = '\nENG-Premier League,2526,Arsenal,Bukayo Saka,ENG,"FW,MF",23'
  assert.equal(parseClubs(season,'',head+line)[0].group,'FW')
  assert.equal(parseClubs(season,'',head+line+line)[0].group,undefined)
  assert.equal(parseClubs(season,'',head+line.replace('Arsenal','Chelsea'))[0].group,undefined)
  assert.equal(parseClubs(season,'','bad data')[0].group,undefined)
})

test('Les repères excluent le joueur, les minutes faibles et les autres compétitions et postes',()=>{
  const mixed = [...archive,{...current,id:'31',name:'defender',group:'DF'},
    {...current,id:'32',name:'other',stats:{...stats,competition:'Autre'}},
    {...current,id:'33',name:'reserve',stats:{...stats,metrics:{goals:84,minutes_played:899}}}]
  const ref = compare(mixed)
  assert.deepEqual(ref.rows[0],{code:'goals',unit:'/90',peers:10,median:.45,percentile:55,value:.5,previous:.3})
  assert.equal(ref.rows.find(r=>r.code==='pass_accuracy').percentile,50)
  assert.ok(!ref.rows.some(r=>r.code==='duel_success'))
  assert.equal(compare(mixed.slice(0,11)),null)
  assert.equal(compare([...archive,peers[0]]),null)
  assert.equal(compare([...archive,current]),null)
  assert.equal(compare([...archive,{...current,id:'99'}]),null)
  assert.equal(benchmarks(archive,'Test',{...stats,source_url:''},'Ailier'),null)
  assert.equal(compare([current,...peers]).rows[0].previous,null)
})

test('L’IA reçoit le contexte sans notes, rapport précédent, autre joueur ni saisie manuelle dans le chat',()=>{
  const ref=compare(archive)
  const messages=seasonMessages(player.name,stats,'Avant-centre',ref,player)
  const info=JSON.parse(messages[1].content)
  assert.equal(info.comparaison.mesures[0].centile,55)
  assert.doesNotMatch(messages[1].content,/PRIVATE|peer/)
  assert.ok(messages.reduce((n,m)=>n+m.content.length,0)<16000)
  shareSeason(player,stats,'Avant-centre',ref)
  assert.equal(readSeason(player).content,messages[1].content)
  assert.equal(readSeason({...player,id:2}),null)
  assert.equal(readSeason({...player,updated_at:'2027'}),null)
  shareSeason(player,{...stats,source_url:''},'Ailier',null)
  assert.equal(readSeason(player),null)
  const result=JSON.stringify({observations:[{code:'goals',lecture:'Supérieur à la médiane.',a_verifier:'Vérifier ses appels.'}]})
  assert.throws(()=>groundedAnalysis(stats,result))
  assert.match(groundedAnalysis(stats,result,ref),/0,45 par 90 min sur 10 autres joueurs/)
})

test('Export structuré avec ou sans analyse',async()=>{
  for (const analysis of ['','Buts · rôle en attaque\nQualité des appels à vérifier.\nÀ observer · Départ de course.']) {
    const doc=await makeSeasonPdf(player.name,stats,'Avant-centre',analysis,compare(archive))
    assert.equal(doc.getNumberOfPages(),analysis?3:2)
    assert.match(doc.output(),/P55/)
    assert.match(doc.output(),/2024\/25/)
  }
})

test('Nationalités, codes et sélections regroupés sans point fictif',()=>{
  for (const [name,code] of Object.entries({'England':'GB-ENG','Scotland':'GB-SCT','Nigeria':'NG','CMR':'CM',
    'Côte d’Ivoire':'CI','Ivory Coast':'CI','UK':'GB','United States':'US','FRA':'FR','France / Canada':'FR'})) {
    assert.equal(countryLocation(name)?.code,code,name)
  }
  const {countries,unknown}=groupCountries(['FRA','France','England','Inconnu',null].map(nationality=>({nationality})))
  assert.equal(countries.length,2)
  assert.equal(countries.find(c=>c.code==='FR').players.length,2)
  assert.equal(unknown.length,2)
})

test('Les points sont centrés, séparés et masqués sur la face arrière',()=>{
  const {countries}=groupCountries(['France','Belgique','England','Scotland','New Zealand'].map(nationality=>({nationality})))
  const center=countryLocation('France')
  for (const [w,h] of [[320,290],[1024,630]]) {
    const points=pins(countries,homeView(center),w,h,'FR')
    assert.equal(points.length,4)
    assert.ok(!points.some(p=>p.group.code==='NZ'))
    assert.ok(Math.abs(points[0].x-w/2)<.01 && Math.abs(points[0].y-h/2)<.01)
    for (const a of points) for (const b of points) if (a!==b) {
      assert.ok(Math.hypot(a.left-b.left,a.top-b.top)>=38)
    }
  }
})
