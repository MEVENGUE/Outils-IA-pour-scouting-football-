import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Crosshair, Maximize2, Minimize2, Minus, Plus } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { fetchPlayers } from '../../api/players'
import { groupCountries, homeView, type View } from './map'
import IntelligenceGlobe from './IntelligenceGlobe'
import './GlobeView.css'

export default function GlobeView() {
  const { player, openPlayer } = useApp()
  const { data, isError, isPending, refetch } = useQuery({ queryKey: ['players'], queryFn: () => fetchPlayers() })
  const { countries, unknown } = useMemo(() => groupCountries(data?.players ?? []), [data])
  const [selected, setSelected] = useState('')
  const [view, setView] = useState<View>()
  const [full, setFull] = useState(false)
  const expand = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const focused = countries.find(c => c.players.some(p => p.id === player?.id))
  const active = selected === '?' ? undefined : countries.find(c => c.code === selected) ?? focused ?? countries[0]
  const camera = view ?? homeView(active)
  const list = active?.players ?? unknown
  function select(code: string) {
    setSelected(code)
    setView(undefined)
  }
  function changeZoom(delta: number) {
    setView({...camera, zoom: Math.min(5, Math.max(.8, camera.zoom + delta))})
  }
  useEffect(() => {
    if (!full) return
    const node = dialog.current!
    node.showModal()
    expand.current?.focus()
    return () => node.close()
  }, [full])

  const body = <section className="globe-view card" aria-label="Carte des nationalités">
    <div className="globe-toolbar">
      <div>
        <h2>Carte des nationalités</h2>
        <p>{isError ? 'Données indisponibles' : isPending ? 'Chargement des fiches…' :
          (data.players.length - unknown.length) + ' profils localisés sur ' + data.players.length + ' · ' + countries.length + ' pays'}</p>
      </div>
      <div className="globe-controls">
        <button className="btn" aria-label="Zoom arrière" disabled={camera.zoom <= .8} onClick={() => changeZoom(-.25)}><Minus size={17}/></button>
        <button className="btn" aria-label="Zoom avant" disabled={camera.zoom >= 5} onClick={() => changeZoom(.25)}><Plus size={17}/></button>
        <button className="btn" aria-label="Recentrer" title="Recentrer" onClick={() => setView(undefined)}><Crosshair size={17}/></button>
        <button className="btn" ref={expand} onClick={() => setFull(v => !v)} aria-label={full ? 'Réduire' : 'Agrandir'}>
          {full ? <Minimize2 size={17}/> : <Maximize2 size={17}/>}
        </button>
      </div>
    </div>
    <div className="globe-body">
      <IntelligenceGlobe markers={countries} view={camera} onMove={setView} selected={active?.code} onSelect={select} />
      <aside className="globe-index">
        <label>Pays ou sélection
          <select className="input" disabled={!data?.players.length} value={active?.code ?? '?'} onChange={e => select(e.target.value)}>
            {countries.map(c => <option key={c.code} value={c.code}>{c.label} ({c.players.length})</option>)}
            {unknown.length > 0 && <option value="?">Non localisés ({unknown.length})</option>}
          </select>
        </label>
        {isError && <button className="btn" onClick={() => void refetch()}>Réessayer</button>}
        {!isPending && !isError && <h3 aria-live="polite">{active?.label ?? (unknown.length ? 'Nationalité à préciser' : 'Aucun profil')}</h3>}
        {list.map(p => <button key={p.id ?? p.name} className="globe-profile" onClick={() => openPlayer(p)}>
          <span><strong>{p.name}</strong><small>{p.current_club || 'Club non renseigné'}</small></span><ArrowUpRight size={16}/>
        </button>)}
        <small>Chaque repère regroupe les joueurs d’un pays. La carte ne représente pas la position des clubs.</small>
      </aside>
    </div>
  </section>
  return full ? createPortal(<dialog className="globe-modal" aria-label="Carte agrandie" ref={dialog} onCancel={() => setFull(false)}>{body}</dialog>, document.body) : body
}
