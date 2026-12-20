import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { askCopilot } from '../api/ai'
import { useSystemHealth } from '../hooks/useSystemHealth'
import { normalize } from '../utils/profile'
import { fetchPlayers, scrapePlayer } from '../api/players'
import { AppContext } from './AppContext'
import { getStoredDocuments, getWatchlistIds, saveStoredDocuments, saveWatchlistIds } from '../utils/storage'
import type {
  ActivityEvent,
  AiStatus,
  AppView,
  CopilotMessage,
  Player,
  StoredDocument,
} from '../types/player'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
})

function AppStateProvider({ children }: { children: ReactNode }) {
  const [activeView, navigate] = useState<AppView>('search')
  const pending = useRef<AbortController | null>(null)
  const { data: health, isError } = useSystemHealth()
  const [player, setPlayer] = useState<Player | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const aiStatus: AiStatus = !isError && health?.openai === 'configured' ? 'ready' : 'unconfigured'
  const [compareA, setCompareA] = useState<Player | null>(null)
  const [compareB, setCompareB] = useState<Player | null>(null)
  const [watchlistIds, setWatchlistIds] = useState<number[]>(() => getWatchlistIds())
  const [activities, setActivities] = useState<ActivityEvent[]>([])
  const [documents, setDocuments] = useState<StoredDocument[]>(() => getStoredDocuments())
  const [copilotMessages, setCopilotMessages] = useState<CopilotMessage[]>([])
  const [copilotLoading, setCopilotLoading] = useState(false)

  const pushActivity = useCallback((label: string, playerName?: string) => {
    setActivities((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        label,
        timestamp: Date.now(),
        playerName,
      },
      ...prev.slice(0, 19),
    ])
  }, [])

  const initialDocuments = useRef(documents)
  useEffect(() => {
    if (documents !== initialDocuments.current && !saveStoredDocuments(documents)) {
      pushActivity('Résumés temporaires · stockage indisponible')
    }
  }, [documents, pushActivity])

  const cancelSearch = useCallback(() => {
    pending.current?.abort()
    pending.current = null
    setLoading(false)
    setError(null)
  }, [])

  const setActiveView = useCallback((view: AppView) => {
    cancelSearch()
    navigate(view)
  }, [cancelSearch])

  const openPlayer = useCallback((profile: Player) => {
    setPlayer(profile)
    setActiveView('dashboard')
    pushActivity('Fiche consultée', profile.name)
  }, [pushActivity, setActiveView])

  const comparePlayer = useCallback((profile: Player) => {
    if (profile.id !== compareA?.id && profile.id !== compareB?.id) {
      if (!compareA || compareB) {
        setCompareA(profile)
        setCompareB(null)
      } else {
        setCompareB(profile)
      }
    }
    setActiveView('compare')
  }, [compareA, compareB, setActiveView])

  const searchPlayer = useCallback(async (name: string) => {
    cancelSearch()
    if (!normalize(name)) {
      setError('Saisissez un nom de joueur.')
      return
    }
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    try {
      const { players } = await queryClient.fetchQuery({
        queryKey: ['players'], queryFn: () => fetchPlayers(),
      })
      if (controller.signal.aborted) return
      const local = players.find(p => normalize(p.name) === normalize(name))
      if (local) return openPlayer(local)
      const result = await scrapePlayer(name.trim(), controller.signal)
      if (controller.signal.aborted) return
      void queryClient.invalidateQueries({ queryKey: ['players'] })
      openPlayer(result.player)
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Recherche indisponible.')
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setLoading(false)
      }
    }
  }, [cancelSearch, openPlayer])

  const toggleWatchlist = useCallback((id: number) => {
    const next = watchlistIds.includes(id) ? watchlistIds.filter(x => x !== id) : [...watchlistIds, id]
    setWatchlistIds(next)
    if (!saveWatchlistIds(next)) pushActivity('Suivi temporaire · stockage indisponible')
    else pushActivity(next.includes(id) ? 'Joueur ajouté au suivi' : 'Joueur retiré du suivi')
  }, [watchlistIds, pushActivity])

  const sendCopilotMessage = useCallback(
    async (content: string) => {
      const userMessage: CopilotMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: player ? player.name + ' · ' + content : content,
      }
      const thinkingId = `t-${Date.now()}`
      setCopilotMessages((prev) => [
        ...prev,
        userMessage,
        { id: thinkingId, role: 'assistant', content: '', thinking: true },
      ])
      setCopilotLoading(true)

      try {
        const { content: answer, sources } = await askCopilot(content, player)
        setCopilotMessages((prev) =>
          prev
            .filter((m) => m.id !== thinkingId)
            .concat({
              id: `a-${Date.now()}`,
              role: 'assistant',
              content: answer,
              sources,
            }),
        )
        pushActivity('Analyse IA générée', player?.name)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur Copilot'
        setCopilotMessages((prev) =>
          prev
            .filter((m) => m.id !== thinkingId)
            .concat({ id: `e-${Date.now()}`, role: 'assistant', content: message }),
        )
      } finally {
        setCopilotLoading(false)
      }
    },
    [player, pushActivity],
  )

  const value = useMemo(
    () => ({
      activeView,
      setActiveView,
      player,
      loading,
      error,
      aiStatus,
      searchPlayer,
      openPlayer,
      comparePlayer,
      cancelSearch,
      compareA,
      compareB,
      setCompareA,
      setCompareB,
      watchlistIds,
      toggleWatchlist,
      activities,
      pushActivity,
      documents,
      setDocuments,
      copilotMessages,
      setCopilotMessages,
      copilotLoading,
      sendCopilotMessage,
    }),
    [
      activeView,
      setActiveView,
      player,
      loading,
      error,
      aiStatus,
      searchPlayer,
      openPlayer,
      comparePlayer,
      cancelSearch,
      compareA,
      compareB,
      watchlistIds,
      toggleWatchlist,
      activities,
      pushActivity,
      documents,
      copilotMessages,
      copilotLoading,
      sendCopilotMessage,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AppStateProvider>{children}</AppStateProvider>
    </QueryClientProvider>
  )
}
