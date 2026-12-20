import { useLayoutEffect, useRef, useState } from 'react'
import { geoGraticule10, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { pins, projection, type View, type Group } from './map'
import world from './world.json'
import './IntelligenceGlobe.css'

// Natural Earth 5.1.2, admin 0, échelle 1:110m. Coordonnées arrondies à 0,001°.
// https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_admin_0_countries.geojson
const grid = geoGraticule10()
type Props = { markers: Group[], selected?: string, view: View, onMove:(view: View)=>void, onSelect:(code: string)=>void }

export default function IntelligenceGlobe({markers, selected, view, onMove, onSelect}:Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{x:number,y:number, start:View, id:number} | null>(null)
  const [{w,h},resize] = useState({w:0,h:0})
  const [unavailable, setUnavailable] = useState(false)
  const visible = pins(markers, view,w,h,selected)
  useLayoutEffect(() => {
    const element = ref.current!
    const update = () => resize({w:element.clientWidth,h:element.clientHeight})
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (!w || !h) return
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) { setUnavailable(true); return }
    const ratio = Math.min(2,window.devicePixelRatio || 1)
    if (canvas.width !== Math.round(w*ratio)) canvas.width = Math.round(w*ratio)
    if (canvas.height !== Math.round(h*ratio)) canvas.height = Math.round(h*ratio)
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.clearRect(0,0,w,h)
    const project = projection(view,w,h)
    const path = geoPath(project,ctx)
    const r = project.scale(), x=w/2, y=h/2
    const ocean = ctx.createRadialGradient(x-.35*r,y-.5*r,0,x,y,r)
    ocean.addColorStop(0,'#274059')
    ocean.addColorStop(.85,'#0c1826')
    ocean.addColorStop(1,'#243f56')
    ctx.save()
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.shadowColor='#69bcff70'
    ctx.shadowBlur=22*ratio
    ctx.fillStyle=ocean
    ctx.fill()
    ctx.shadowBlur=0
    ctx.strokeStyle='#8cc6e5aa'
    ctx.lineWidth=1.35
    ctx.stroke()
    ctx.clip()
    ctx.beginPath()
    path(grid)
    ctx.strokeStyle='#9ecbed2b'
    ctx.lineWidth=.55
    ctx.stroke()
    const marked = new Set(markers.map(g => g.code.slice(0,2)))
    for (const country of world.features) {
      const code=country.properties.code
      ctx.beginPath()
      path(country as GeoPermissibleObjects)
      ctx.fillStyle=code===selected?.slice(0,2)?'#da4b39':marked.has(code)?'#976359':'#55728b'
      ctx.fill()
      ctx.lineWidth=.65
      ctx.strokeStyle='#162d42'
      ctx.stroke()
    }
    const light=ctx.createRadialGradient(x-.33*r,y-.45*r,.1*r,x,y,r)
    light.addColorStop(0,'#c6ebff25')
    light.addColorStop(.58,'#05081815')
    light.addColorStop(.96,'#0306129b')
    light.addColorStop(1,'#82d1f655')
    ctx.fillStyle=light
    ctx.fillRect(0,0,w,h)
    ctx.restore()
    for (const p of pins(markers,view,w,h,selected)) {
      ctx.beginPath()
      ctx.moveTo(p.x,p.y)
      ctx.lineTo(p.left,p.top)
      ctx.strokeStyle='#ffe2d6'
      ctx.lineWidth=1
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(p.x,p.y,2.4,0,Math.PI*2)
      ctx.fillStyle='#ffe2d6'
      ctx.fill()
    }
  },[markers,selected,view,w,h])

  function rotate(start:View, dx:number, dy:number) {
    onMove({...start,lng:((start.lng+dx+540)%360+360)%360-180,lat:Math.min(89,Math.max(-89,start.lat+dy))})
  }
  return <div className="intel-globe">
    <canvas ref={ref} tabIndex={0} role="img" aria-label="Globe des nationalités. Faites glisser ou utilisez les flèches pour le faire pivoter."
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,start:view}
      }}
      onLostPointerCapture={() => {drag.current=null}}
      onPointerMove={e => {
        const d=drag.current
        if (!d || d.id!==e.pointerId) return
        const scale=130/(Math.min(w,h)*d.start.zoom)
        rotate(d.start,(d.x-e.clientX)*scale,(e.clientY-d.y)*scale)
      }}
      onKeyDown={e => {
        const step=12/view.zoom
        if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return
        e.preventDefault()
        rotate(view,e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0,e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0)
      }}/>
    {!unavailable && visible.map(({group,left,top}) => <button key={group.code}
      aria-label={group.label+' · '+group.players.length} title={group.label}
      className="globe-dot" style={{left,top}} aria-pressed={selected===group.code}
      onClick={() => onSelect(group.code)}>{group.players.length}</button>)}
    <span className="globe-hint">{unavailable ? 'Affichage indisponible. Utilisez la liste des pays.' : 'Glisser pour tourner · Flèches du clavier'}</span>
  </div>
}
