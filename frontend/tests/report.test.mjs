import test from 'node:test'
import assert from 'node:assert/strict'
import { makeReportPdf } from '../src/features/reports/pdf.ts'
import { formatAnalysis } from '../src/utils/typography.ts'

test('Les analyses distinguent les incises, les puces et les données manquantes', () => {
  const text = 'Jean-Pierre \u2014 très actif \u2014 joue à droite.\n\u2014 Revoir le match.\nPasses : \u2014'
  assert.equal(formatAnalysis(text), 'Jean-Pierre, très actif, joue à droite.\n• Revoir le match.\nPasses : N/D')
  assert.equal(formatAnalysis('Bilan \u2014 stable \u2014.'), 'Bilan, stable.')
  assert.equal(formatAnalysis('2026-2027, 0 but.'), '2026-2027, 0 but.')
})

test('Le rapport génère un PDF paginé sans perdre les dernières observations', async () => {
  const pdf = await makeReportPdf('Joueur témoin', formatAnalysis('Observation sur le terrain\n'.repeat(100) + 'Derniere observation \u2014 a confirmer'))
  const bytes = pdf.output()
  assert.ok(pdf.getNumberOfPages() >= 3)
  assert.ok(bytes.startsWith('%PDF-'))
  assert.ok(bytes.includes('Derniere observation, a confirmer'))
})
