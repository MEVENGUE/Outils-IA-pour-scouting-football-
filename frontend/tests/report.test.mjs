import test from 'node:test'
import assert from 'node:assert/strict'
import { makeReportPdf } from '../src/features/reports/pdf.ts'

test('Le rapport génère un PDF paginé sans perdre les dernières observations', async () => {
  const pdf = await makeReportPdf('Joueur témoin', 'Observation sur le terrain\n'.repeat(100) + 'Derniere observation')
  const bytes = pdf.output()
  assert.ok(pdf.getNumberOfPages() >= 3)
  assert.ok(bytes.startsWith('%PDF-'))
  assert.ok(bytes.includes('Derniere observation'))
})
