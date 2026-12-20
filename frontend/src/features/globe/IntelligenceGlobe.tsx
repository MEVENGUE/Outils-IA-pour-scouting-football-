import { useEffect, useRef, useState } from 'react'
import GlobeGL, { type GlobeMethods } from 'react-globe.gl'
import type { Player } from '../../types/player'
import { countryName } from '../../utils/profile'
import './IntelligenceGlobe.css'

interface Marker { lat: number; lng: number; player: Player }
interface Props {
  markers: Marker[]
  focusPlayer: Player | null
  altitude: number
  onSelect: (player: Player) => void
}

export default function IntelligenceGlobe({ markers, focusPlayer, altitude, onSelect }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const globe = useRef<GlobeMethods | undefined>(undefined)
  const [size, setSize] = useState({width:0, height:0})
  const [ready, setReady] = useState(false)
  const focus = markers.find(m => m.player.id === focusPlayer?.id)
  const {lat = 30, lng = 8} = focus ?? {}
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({width, height})
    })
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (ready) globe.current?.pointOfView({lat, lng}, 600)
  }, [ready, lat, lng])
  useEffect(() => {
    if (ready) globe.current?.pointOfView({altitude}, 350)
  }, [ready, altitude])
  return (
    <div ref={host} className="intel-globe">
      {size.width > 0 && <GlobeGL
        ref={globe} width={size.width} height={size.height}
        globeImageUrl="https://unpkg.com/three-globe/example/img/earth-dark.jpg"
        backgroundColor="#080e11"
        pointsData={markers}
        pointColor={d => d === focus ? '#fff29f' : '#70f5b5'}
        pointRadius={d => d === focus ? 1.65 : 1}
        pointLabel={d => {
          const p = (d as Marker).player
          const label = document.createElement('span')
          label.textContent = p.name + ' · ' + countryName(p.nationality)
          return label.innerHTML
        }}
        pointAltitude={.025}
        onPointClick={d => onSelect((d as Marker).player)}
        atmosphereColor="#70f5b5" atmosphereAltitude={.12}
        onGlobeReady={() => setReady(true)}
      />}
    </div>
  )
}
