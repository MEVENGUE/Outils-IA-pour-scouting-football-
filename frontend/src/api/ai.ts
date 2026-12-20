import { apiFetch } from './client'
import type { Player } from '../types/player'

export async function askCopilot(
  prompt: string,
  player?: Player | null,
): Promise<{ content: string; sources: string[] }> {
  const systemContext = player
    ? `Joueur analysé: ${JSON.stringify({
        name: player.name,
        age: player.age,
        nationality: player.nationality,
        club: player.current_club,
        position: player.position,
        market_value: player.market_value,
        goals: player.stats_available === true ? player.goals : null,
        assists: player.stats_available === true ? player.assists : null,
        appearances: player.stats_available === true ? player.appearances : null,
        stats_season: player.stats_season,
        updated_at: player.updated_at,
        stats_available: player.stats_available,
      })}`
    : 'Aucun joueur sélectionné.'

  const response = await apiFetch<{
    choices?: { message?: { content?: string } }[]
  }>('/ai', {
    method: 'POST',
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.4,
      max_tokens: 1200,
      messages: [
        {
          role: 'system',
          content:
            'Tu es X-SCOUT AI Copilot, expert en scouting football. Réponds en français, de façon structurée et professionnelle. Utilise uniquement les données fournies, indique clairement si une information manque.',
        },
        { role: 'system', content: systemContext },
        { role: 'user', content: prompt },
      ],
    }),
  }, 90_000)

  const content = response.choices?.[0]?.message?.content?.trim() ?? ''
  if (!content) throw new Error('L’assistant n’a renvoyé aucun texte.')
  const sources = player ? ['Fiche X-SCOUT'] : []
  if (player?.stats_source) sources.push(player.stats_source)
  if (player?.source_transfermarkt) sources.push('Données archivées de Transfermarkt')

  return { content, sources }
}

export async function analyzeDocumentText(
  fileName: string,
  text: string,
): Promise<{ summary: string; insights: string[] }> {
  const response = await apiFetch<{
    choices?: { message?: { content?: string } }[]
  }>('/ai', {
    method: 'POST',
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.3,
      max_tokens: 900,
      messages: [
        {
          role: 'system',
          content:
            'Analyse ce document football/scouting. Réponds en JSON strict: {"summary":"...","insights":["...","..."]}. Pas de markdown.',
        },
        {
          role: 'user',
          content: `Document: ${fileName}\n\n${text.slice(0, 12000)}`,
        },
      ],
    }),
  }, 90_000)

  const raw = response.choices?.[0]?.message?.content?.trim() ?? ''
  if (!raw) throw new Error('Aucun résumé reçu.')
  try {
    const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim()) as {
      summary?: string
      insights?: string[]
    }
    return {
      summary: typeof parsed.summary === 'string' ? parsed.summary : raw,
      insights: Array.isArray(parsed.insights) ? parsed.insights.filter(i => typeof i === 'string') : [],
    }
  } catch {
    return { summary: raw, insights: [] }
  }
}
