// Toutes les colonnes peuvent contenir des chaînes fournies par une source externe.
function cell(value: unknown) {
  const text = String(value ?? '')
  const safe = /^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text) ? "'" + text : text
  return '"' + safe.replace(/"/g, '""') + '"'
}

export function asCsv(rows: unknown[][]) {
  return '\ufeff' + rows.map(row => row.map(cell).join(';')).join('\r\n')
}
