export async function makeReportPdf(name: string, report: string) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF()
  let y = 0
  function heading() {
    pdf.setFillColor(18, 18, 21).rect(0, 0, 210, 35, 'F')
    pdf.setFillColor(254, 56, 30).rect(0, 35, 210, 1, 'F')
    pdf.setTextColor(255, 124, 104).setFontSize(10).text('X-SCOUT   /   RAPPORT DE RECRUTEMENT', 16, 13)
    pdf.setTextColor(255).setFontSize(17).text(name, 16, 26, {maxWidth: 175})
    pdf.setTextColor(25, 25, 29).setFontSize(11)
    y = 48
  }
  heading()
  const lines: string[] = pdf.splitTextToSize(report.replace(/[\u202f\u00a0]/g, ' '), 177)
  for (const line of lines) {
    if (y > 278) { pdf.addPage(); heading() }
    pdf.text(line, 16, y)
    y += 6
  }
  return pdf
}
