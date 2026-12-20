import { useMemo, useState } from 'react'
import { Upload } from 'lucide-react'
import { analyzeDocumentText } from '../../api/ai'
import { useApp } from '../../context/AppContext'
import { extractTextFromFile } from '../../utils/storage'
import type { StoredDocument } from '../../types/player'
import { formatAnalysis } from '../../utils/typography'

export default function DocumentCenterView() {
  const { documents, setDocuments, pushActivity, aiStatus } = useApp()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    if (!query.trim()) return documents
    return documents.filter((doc) => doc.name.toLowerCase().includes(query.toLowerCase()))
  }, [documents, query])

  const onUpload = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    setError(null)

    for (const file of Array.from(files)) {
      const doc: StoredDocument = {
        id: `${Date.now()}-${file.name}`,
        name: file.name,
        type: file.type || file.name.split('.').pop() || 'unknown',
        size: file.size,
        uploadedAt: Date.now(),
        status: 'analyzing',
      }

      setDocuments(prev => [doc, ...prev])

      try {
        if (file.size > 10 * 1024 * 1024) throw new Error('Taille maximale de 10 Mo par fichier.')
        const text = await extractTextFromFile(file)
        if (!text.trim()) throw new Error('Aucun texte lisible dans ce document.')
        const analysis = await analyzeDocumentText(file.name, text)
        setDocuments((prev) => {
          const next = prev.map((item) =>
            item.id === doc.id
              ? {
                  ...item,
                  status: 'complete' as const,
                  summary: analysis.summary,
                  insights: analysis.insights,
                }
              : item,
          )
          return next
        })
        pushActivity('Document analysé', file.name)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Échec de l’analyse'
        setDocuments((prev) => {
          const next = prev.map((item) =>
            item.id === doc.id ? { ...item, status: 'error' as const, error: message } : item,
          )
          return next
        })
        setError(message)
      }
    }

    setBusy(false)
  }

  return (
    <div className="card view-card--compact">
      <div className="view-header">
        <div>
          <h2>Analyse de documents</h2>
          <p>
            {aiStatus === 'ready' ? 'Le nom et les 12 000 premiers caractères des fichiers TXT, CSV, MD, JSON ou PDF sélectionnés seront transmis à OpenAI. Les résumés sont conservés dans le navigateur.' : 'Analyse IA indisponible. Consultez vos résumés enregistrés sur cet appareil.'}
          </p>
        </div>
        {aiStatus === 'ready' && <div className="view-actions">
          <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
            <Upload size={16} /> Analyser
            <input
              type="file"
              hidden
              multiple
              accept=".txt,.csv,.md,.json,.pdf"
              onChange={(e) => { void onUpload(e.target.files); e.target.value = '' }}
              disabled={busy || aiStatus !== 'ready'}
            />
          </label>
        </div>}
      </div>

      <input
        className="input"
        style={{ marginTop: '1rem' }}
        placeholder="Rechercher un document…" aria-label="Rechercher un document"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {error && <div className="error-banner" style={{ marginTop: '1rem' }}>{error}</div>}

      <div className="list-stack">
        {filtered.length === 0 ? (
          <div className="empty-state">Aucun document trouvé.</div>
        ) : (
          filtered.map((doc) => (
            <div key={doc.id} className="card" style={{ padding: '0.85rem' }}>
              <div className="view-header" style={{ marginBottom: 0 }}>
                <strong style={{ wordBreak: 'break-word' }}>{doc.name}</strong>
                <span className={`badge ${doc.status === 'complete' ? 'success' : doc.status === 'error' ? 'warning' : ''}`}>
                  {{complete:'Terminé', pending:'En attente', analyzing:'En cours', error:'Échec'}[doc.status]}
                </span>
              </div>
              <div style={{ color: 'var(--muted)', fontSize: '0.78rem', marginTop: '0.35rem' }}>
                {new Date(doc.uploadedAt).toLocaleString()} · {(doc.size / 1024).toFixed(1)} Ko
              </div>
              {doc.summary && <p style={{ marginTop: '0.65rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{formatAnalysis(doc.summary)}</p>}
              {doc.insights && doc.insights.length > 0 && (
                <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem' }}>
                  {doc.insights.map((insight) => (
                    <li key={insight}>{formatAnalysis(insight).replace(/^• /, '')}</li>
                  ))}
                </ul>
              )}
              <button className="btn" onClick={() => { const next = documents.filter(d => d.id !== doc.id); setDocuments(next) }}>Retirer le résumé</button>
              {doc.error && <div className="error-banner" style={{ marginTop: '0.65rem' }}>{doc.error}</div>}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
