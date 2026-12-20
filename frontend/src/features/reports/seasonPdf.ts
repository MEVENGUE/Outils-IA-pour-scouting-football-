import { metrics, metricText, metricValue, roleFor, type AdvancedStats, type MetricKey } from '../dashboard/advanced.ts'
import { period, possessionNote, priorityKeys, statKeys } from '../dashboard/seasonReport.ts'
import { referenceText, type Reference } from '../dashboard/benchmarks.ts'

const ink = '#181923', grey = '#545965', accent = '#C43420', white = '#FFFFFF', pale = '#F2F3F6'
function clean(s: string) {
  return s.replace(/\s+/g,' ').replace(/[‐‑–—]/g,'-').replace(/’/g,"'").replace(/œ/g,'oe')
    .replace(/[^\x20-\xff]/gu, c => c.normalize('NFD').replace(/\p{M}/gu,''))
}

export async function makeSeasonPdf(name: string, stats: AdvancedStats, position: string, analysis: string, reference?: Reference | null) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({unit:'mm',format:'a4'})
  const role = roleFor(position)
  const keys = statKeys.filter(k => metricValue(stats,k) !== null)
  pdf.setProperties({title:'X-SCOUT | ' + name + ' | ' + period(stats),author:'X-SCOUT'})
  let y = 0
  function font(size: number, bold: boolean, color: string) {
    pdf.setFont('helvetica',bold?'bold':'normal').setFontSize(size).setTextColor(color)
  }
  function text(s: string,x:number,top:number,size=10,bold=false,color=ink,right=false,width=178) {
    font(size,bold,color)
    let line = clean(s)
    if (pdf.getTextWidth(line) > width) {
      line = (pdf.splitTextToSize(line,width-4) as string[])[0] + '...'
    }
    pdf.text(line,x,top,{align:right?'right':'left'})
  }
  function rect(x:number,top:number,w:number,h:number,color:string) {
    pdf.setFillColor(color).rect(x,top,w,h,'F')
  }
  function page(title:string) {
    if (y) pdf.addPage()
    rect(0,0,210,41,ink)
    rect(0,41,210,1.2,'#FC432B')
    text('X-SCOUT    /    RECRUTEMENT',16,11,9,true,'#FF806B')
    text(title.toUpperCase(),194,11,9,true,white,true,92)
    text(name,16,25,22,true,white,false,122)
    text(role.label,194,25,11,true,white,true,53)
    text(period(stats),16,35,10,false,'#D6D9E1')
    y = 54
  }
  function space(h:number) {
    if (y+h>274) page('Suite du rapport')
  }
  function paragraph(s:string, size=10, color=grey, bold=false) {
    font(size,bold,color)
    const lines: string[] = pdf.splitTextToSize(clean(s),177)
    const step = size * .5
    for (const line of lines) {
      space(step)
      text(line,16,y,size,bold,color)
      y+=step
    }
    y+=2
  }
  function title(s:string) {
    space(17)
    text(s,16,y,13,true,ink)
    y+=8
  }
  function stat(k:MetricKey) {
    return metricText(stats,k)
  }
  function header() {
    text('INDICATEUR',18,y,8,true,grey)
    text('TOTAL OU TAUX',149,y,8,true,grey,true)
    text('PAR 90 MIN',191,y,8,true,grey,true)
    y+=6
  }
  function statRow(k:MetricKey,i:number) {
    if (i%2===0) rect(16,y-4.1,178,5.6,pale)
    text(metrics[k].label,18,y,9,false,ink,false,93)
    text(stat(k),149,y,9,true,ink,true,38)
    const normal = metrics[k].unit !== 'percent' && !['appearances','minutes_played','clean_sheets'].includes(k)
    if (normal && metricValue(stats,k,true) !== null) text(metricText(stats,k,true),191,y,9,false,ink,true,38)
    y+=5.6
  }
  page('Synthèse par poste')
  const highlights:MetricKey[] = role.label === 'Gardien' ? ['saves','goals_conceded'] : ['goals','assists']
  const cards = [...new Set<MetricKey>(['minutes_played','appearances',...highlights,...priorityKeys(stats,position),...keys])]
    .filter(k => keys.includes(k)).slice(0,4)
  cards.forEach((k,i) => {
    const x = 16+i*45
    rect(x,y-5,43,23,pale)
    text(metrics[k].label,x+3,y+1,8.5,true,grey,false,38)
    text(stat(k),x+3,y+12,15,true,ink,false,37)
  })
  y+=30
  if (reference) {
    title('Repères du championnat  /  '+reference.group)
    paragraph('Même saison et poste principal FBref. Volumes par 90 minutes et taux en %. Le centile situe chaque mesure dans le groupe. Il ne représente pas une note de qualité.',9)
    y+=3
    text('MESURE',18,y,8,true,grey)
    for (const [label,x] of [['JOUEUR',96],['MÉDIANE',120],[reference.previousSeason || '',144],['PAIRS',160],['CENTILE',191]] as const) {
      text(label,x,y,8,true,grey,true)
    }
    y+=8
    for (const [i,r] of reference.rows.entries()) {
      if (i%2===0) rect(16,y-6,178,10,pale)
      text(metrics[r.code].label,18,y,8.6,false,ink,false,58)
      text(referenceText(r.value,r.unit),96,y,9,true,ink,true)
      text(referenceText(r.median,r.unit),120,y,9,false,grey,true)
      if (reference.previousSeason) text(referenceText(r.previous,r.unit),144,y,9,false,grey,true)
      text(String(r.peers),160,y,9,false,ink,true)
      rect(164,y-2.6,15,1.9,'#DCDFE6')
      if (r.percentile) rect(164,y-2.6,15*r.percentile/100,1.9,accent)
      text('P'+r.percentile,192,y,8,true,accent,true)
      y+=10
    }
    y+=3
    paragraph('Au moins 900 minutes par joueur et 10 autres joueurs par mesure. Les ex aequo comptent pour moitié. Les valeurs de la saison précédente concernent le joueur dans le même club et le même championnat.',9)
  } else {
    title('Priorités du poste')
    header()
    priorityKeys(stats,position).forEach(statRow)
    y+=6
    paragraph('Pas de groupe de comparaison fiable pour cette période. Les données manquantes ne sont pas assimilées à zéro.')
  }
  y+=5
  title('Mission vidéo')
  paragraph(role.focus,11,ink)
  if ((metricValue(stats,'minutes_played')??0)<450) paragraph('Temps de jeu limité ou inconnu. Confirmer les observations sur plusieurs rencontres.',9,accent,true)
  if (possessionNote(stats)) paragraph(possessionNote(stats),9)
  if (analysis) {
    page('Analyse assistée par IA')
    title('Hypothèses à vérifier en match')
    paragraph('Les chiffres sont calculés par X-SCOUT. Les interprétations de l’IA restent à confronter à la vidéo et aux consignes du staff.',9)
    for (const block of analysis.split('\n\n')) {
      const [heading,...lines] = block.split('\n')
      if (!lines.length) { space(20); paragraph(heading,9,grey,true); continue }
      space(52)
      rect(16,y,178,.3,'#DBDDE3')
      y+=8
      paragraph(heading,11,ink,true)
      for (const line of lines) {
        const check = line.startsWith('À observer')
        paragraph(line, line.startsWith('Médiane')?9:10,check?accent:grey,check)
      }
      y+=4
    }
  }
  page('Données et méthode')
  header()
  for (const group of new Set(keys.map(k=>metrics[k].group))) {
    const rows = keys.filter(k=>metrics[k].group===group)
    if (y+9+rows.length*5.6>273) { page('Données et méthode'); header() }
    text(group.toUpperCase(),18,y,8,true,accent)
    y+=5.7
    rows.forEach(statRow)
    y+=2
  }
  y+=3
  paragraph('Seules les mesures disponibles sont présentées. Les taux conservent leur dénominateur. Une passe clé précède un tir. Les xG et xA sont des estimations du fournisseur.',8.8)
  const pages = pdf.getNumberOfPages()
  for (let i=1;i<=pages;i++) {
    pdf.setPage(i)
    rect(16,279,178,.3,'#DBDDE3')
    text('Source · '+stats.source,16,286,8,true,grey,false,153)
    if (/^https:\/\//.test(stats.source_url)) pdf.link(16,281,150,8,{url:stats.source_url})
    text(i+'  /  '+pages,194,286,9,true,ink,true)
  }
  return pdf
}
