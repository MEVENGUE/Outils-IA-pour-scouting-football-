import { API_URL } from './config'

const publicErrors: Record<string, string> = {
  ai_unconfigured: 'L’IA n’est pas configurée sur le serveur.',
  ai_auth: 'OpenAI a refusé l’accès du serveur. L’administrateur doit vérifier la clé et ses autorisations.',
  ai_quota: 'Le quota OpenAI du projet est épuisé. Vérifiez le solde du compte API.',
  ai_rate_limit: 'La limite de demandes IA est atteinte. Réessayez plus tard.',
  ai_timeout: 'L’analyse prend trop de temps. Réessayez dans un instant.',
  ai_unavailable: 'L’IA ne répond pas pour le moment. La fiche reste disponible.',
  ai_truncated: 'L’analyse reçue est incomplète. Réessayez.',
  profile_changed: 'La fiche a été actualisée. Rouvrez-la avant de générer le rapport.',
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 12_000,
): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timeoutId = window.setTimeout(abort, timeoutMs)
  if (options.signal?.aborted) abort()
  else options.signal?.addEventListener('abort', abort, { once: true })
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })
    if (!response.ok) {
      const detail = (await response.json().catch(() => null))?.detail
      if (typeof detail === 'string' && Object.prototype.hasOwnProperty.call(publicErrors, detail)) throw new Error(publicErrors[detail])
      if (path === '/scrape-player' && response.status === 502) throw new Error('Les sources en ligne sont injoignables. Réessayez plus tard.')
      if (path === '/scrape-player' && response.status === 404) throw new Error('Aucun profil vérifiable. Précisez le prénom et le nom du joueur.')
      if (response.status === 404) throw new Error('Joueur introuvable. Vérifiez le nom complet.')
      if (response.status === 429) throw new Error('Trop de demandes. Réessayez dans quelques minutes.')
      if (response.status === 422 || response.status === 400) throw new Error('Vérifiez les informations saisies.')
      throw new Error(`Service indisponible (HTTP ${response.status}). Réessayez plus tard.`)
    }
    return await response.json() as T
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Délai dépassé. Réessayez dans un instant.')
    if (error instanceof TypeError || error instanceof SyntaxError) {
      throw new Error('Impossible de joindre le serveur X-SCOUT.')
    }
    throw error
  } finally {
    options.signal?.removeEventListener('abort', abort)
    window.clearTimeout(timeoutId)
  }
}
