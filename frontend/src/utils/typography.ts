export const MISSING = 'N/D'

// Les anciennes fiches peuvent contenir un signe à la place d’une valeur nulle.
export function fieldText(value?: string | null) {
  const text = value?.trim()
  return !text || text === '\u2014' ? MISSING : text
}

// Appliquer aussi aux analyses déjà enregistrées, sans modifier les notes du recruteur.
export function formatAnalysis(text: string) {
  return text
    .replace(/^[ \t]*\u2014[ \t]*$/gm, MISSING)
    .replace(/^([ \t]*)\u2014[ \t]*/gm, '$1• ')
    .replace(/:[ \t]*\u2014[ \t]*$/gm, ': ' + MISSING)
    .replace(/[ \t]*\u2014[ \t]*(?=[.,;:!?…)]|$)/gm, '')
    .replace(/([.,;:!?…])[ \t]*\u2014[ \t]*/g, '$1 ')
    .replace(/[ \t]*\u2014[ \t]*/g, ', ')
}
