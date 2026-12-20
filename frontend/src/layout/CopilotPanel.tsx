import { Send, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { readSeason, subscribeSeason } from '../features/dashboard/copilotSeason'
import { useApp } from '../context/AppContext'
import { formatAnalysis } from '../utils/typography'
import './CopilotPanel.css'

export default function CopilotPanel({open, onClose}: {open: boolean; onClose: () => void}) {
  const { copilotMessages, sendCopilotMessage, copilotLoading, aiStatus, player } = useApp()
  const [input, setInput] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const messages = useRef<HTMLDivElement>(null)
  const ready = aiStatus === 'ready'
  const season = useSyncExternalStore(subscribeSeason, () => readSeason(player))
  useEffect(() => {
    if (open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open])
  useEffect(() => {
    if (messages.current && open) messages.current.scrollTop = messages.current.scrollHeight
  }, [open, copilotMessages])

  return (
    <dialog ref={dialog} onClose={onClose} className="copilot" aria-label="Copilote IA">
      <header>
        <Sparkles size={20} />
        <strong>Copilote IA</strong>
        <button className="icon-btn" aria-label="Fermer" onClick={onClose}><X size={20} /></button>
      </header>
      <div className="copilot-log" ref={messages} role="log">
        {copilotMessages.map(message => (
          <div key={message.id} className={message.role}>
            {message.thinking ? 'Analyse en cours…' : message.role === 'assistant' ? formatAnalysis(message.content) : message.content}
            {!!message.sources?.length && <small>{message.sources.join(' · ')}</small>}
          </div>
        ))}
      </div>
      <div className="copilot-context">
        <strong>{player?.name ?? 'Aucune fiche sélectionnée'}</strong>
        {ready ? <>
          {season && <p>{season.label}</p>}
          <p>Votre question et {season ? 'les statistiques publiques de cette période' : 'les données de la fiche'} sont envoyées à OpenAI. Vos notes restent sur cet appareil.</p>
          {player && [season ? 'Analyser les passes et les duels' : 'Résumer la fiche', 'Préparer un plan d’observation', 'Identifier les données manquantes'].map(prompt =>
            <button key={prompt} className="btn" disabled={copilotLoading} onClick={() => setInput(prompt)}>{prompt}</button>)}
        </> : <p>Le copilote est indisponible. Vérifiez la connexion et la configuration OpenAI du serveur. Les notes et les rapports PDF restent utilisables.</p>}
      </div>
      <form onSubmit={event => {
        event.preventDefault()
        if (!input.trim() || !ready || copilotLoading) return
        void sendCopilotMessage(input.trim())
        setInput('')
      }}>
        <input aria-label="Question" className="input" maxLength={4000} placeholder="Poser une question…" value={input} disabled={!ready || copilotLoading}
          onChange={event => setInput(event.target.value)} />
        <button aria-label="Envoyer" className="btn btn-primary" disabled={!ready || copilotLoading || !input.trim()}><Send size={16} /></button>
      </form>
    </dialog>
  )
}
