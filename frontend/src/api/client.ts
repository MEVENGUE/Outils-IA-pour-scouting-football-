import { API_URL } from './config'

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
