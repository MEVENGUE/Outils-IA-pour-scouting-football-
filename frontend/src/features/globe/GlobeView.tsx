import { lazy, Suspense, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Maximize2, Minimize2, ZoomIn, ZoomOut } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { fetchPlayers } from '../../api/players'
import { countryCoords } from '../../utils/countryCoords'
import { countryName } from '../../utils/profile'
import './GlobeView.css'

const IntelligenceGlobe = lazy(() => import('./IntelligenceGlobe'))

export default function GlobeView() {
  const { player, openPlayer } = useApp()
  const [fullscreen, setFullscreen] = useState(false)
  const [altitude, setAltitude] = useState(2)
  const [webgl] = useState(() => {
    const ctx = document.createElement('canvas').getContext('webgl2')
    ctx?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(ctx)
  })
  const { data, isError } = useQuery({ queryKey: ['players'], queryFn: () => fetchPlayers() })
  const markers = (data?.players ?? []).flatMap(p => {
    const coords = p.nationality ? countryCoords[p.nationality] : null
    return coords ? [{...coords, player: p}] : []
  })
  return (
    <section className={`globe-view card ${fullscreen ? 'fullscreen' : ''}`}>
      <div className="globe-toolbar">
        <div>
          <h3>Carte des nationalités</h3>
          <p>{isError ? 'Données indisponibles' : data ? markers.length + ' profils localisés sur ' + data.players.length : 'Localisation des profils…'}</p>
        </div>
        {webgl && <div className="globe-controls">
          <button className="btn" aria-label="Zoom avant" disabled={altitude <= .6} onClick={() => setAltitude(n => Math.max(.6,n - .4))}>
            <ZoomIn size={16} />
          </button>
          <button className="btn" aria-label="Zoom arrière" disabled={altitude >= 4} onClick={() => setAltitude(n => Math.min(4,n + .4))}>
            <ZoomOut size={16} />
          </button>
          <button className="btn" onClick={() => setFullscreen(v => !v)} aria-label={fullscreen ? 'Réduire' : 'Agrandir'}>
            {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>}
      </div>
      {webgl ? <Suspense fallback={<div className="globe-loader skeleton" />}>
        <IntelligenceGlobe markers={markers} focusPlayer={player} altitude={altitude} onSelect={openPlayer} />
      </Suspense> : <p className="empty-state">WebGL indisponible sur cet appareil.</p>}
      <div className="globe-toolbar">
        {markers.map(({player:p}) => <button key={p.id} className="btn" onClick={() => openPlayer(p)}>{p.name} · {countryName(p.nationality)}</button>)}
      </div>
    </section>
  )
}
