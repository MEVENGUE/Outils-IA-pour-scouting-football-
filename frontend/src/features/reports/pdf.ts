export async function makeReportPdf(name: string, report: string) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF()
  let y = 0
  function heading() {
    pdf.setFont('helvetica', 'normal')
    pdf.setFillColor(18, 18, 21).rect(0, 0, 210, 35, 'F')
    pdf.setFillColor(254, 56, 30).rect(0, 35, 210, 1, 'F')
    pdf.setTextColor(255, 124, 104).setFontSize(10).text('X-SCOUT   /   RAPPORT DE RECRUTEMENT', 16, 13)
    pdf.setTextColor(255).setFontSize(17).text(name, 16, 26, {maxWidth: 175})
    pdf.setTextColor(25, 25, 29).setFontSize(11)
    y = 48
  }
  heading()
  const season = report.startsWith('Analyse par poste · ')
  const parts = season ? report.split('\f') : [report]
  for (const [index, part] of parts.entries()) {
    if (index) { pdf.addPage(); heading() }
    const compact = season && index === 0
    const step = compact ? 4.1 : 6
    for (const row of part.replace(/[\u202f\u00a0]/g, ' ').split('\n')) {
      if (!row.trim()) { y += compact ? 1.65 : step; continue }
      const title = season && (row.toUpperCase() === row || row.startsWith('Analyse par poste · ') ||
        (index > 0 && /^[^:]{1,60} : \d/.test(row)))
      if (title && y > 278 - step * 2) { pdf.addPage(); heading() }
      pdf.setFont('helvetica', title ? 'bold' : 'normal').setFontSize(compact ? 9.5 : 11)
      const lines: string[] = pdf.splitTextToSize(row, 177)
      for (const line of lines) {
        if (y > 278) { pdf.addPage(); heading(); pdf.setFontSize(compact ? 9.5 : 11) }
        if (title) pdf.setTextColor(180, 39, 20)
        else pdf.setTextColor(25, 25, 29)
        pdf.text(line, 16, y)
        y += step
      }
    }
  }
  return pdf
}
