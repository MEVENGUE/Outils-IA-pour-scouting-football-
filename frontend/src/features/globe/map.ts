import { geoDistance, geoOrthographic } from 'd3-geo'
import { countryLocation, type Location } from '../../utils/countryCoords.ts'
import type { Player } from '../../types/player'

export type Group = Location & { players: Player[] }
export type View = { lat: number; lng: number; zoom: number }
export function groupCountries(players: Player[]) {
  const groups = new Map<string, Group>()
  const unknown: Player[] = []
  for (const p of players) {
    const location = countryLocation(p.nationality)
    if (!location) { unknown.push(p); continue }
    const group = groups.get(location.code) ?? {...location, players: [] as Player[]}
    group.players.push(p)
    groups.set(location.code, group)
  }
  return {countries: Array.from(groups.values()).sort((a,b) => a.label.localeCompare(b.label,'fr')), unknown}
}

export function homeView(focus?: Location): View {
  return { lat: focus?.lat ?? 24, lng: focus?.lng ?? 8, zoom: 1 }
}

export function projection(view: View, w: number, h: number) {
  return geoOrthographic().translate([w / 2,h / 2]).scale(Math.min(w,h) * .434 * view.zoom)
    .rotate([-view.lng, -view.lat, 0]).clipAngle(90).precision(.5)
}

// Décaler les pastilles voisines à l’écran, en conservant la position exacte du point sur le globe.
export function pins(groups: Group[], view: View, w: number, h: number, active?: string) {
  const project = projection(view,w,h)
  const result: {group:Group; x:number; y:number; left:number; top:number}[] = []
  for (const group of [...groups].sort((a,b) => Number(b.code === active) - Number(a.code === active))) {
    const coord: [number,number] = [group.lng,group.lat]
    if (geoDistance([view.lng,view.lat],coord) >= Math.PI/2) continue
    const [x,y] = project(coord)!
    if (x < 0 || y < 0 || x > w || y > h) continue
    for (let i=0;i<100;i++) {
      const angle = 2.4 * i
      const left = x + Math.cos(angle) * 20 * Math.sqrt(i)
      const top = y + Math.sin(angle) * 20 * Math.sqrt(i)
      if (left<19 || top<19 || left>w-19 || top>h-19 ||
        result.some(p => Math.hypot(p.left-left,p.top-top) < 38)) continue
      result.push({group,x,y,left,top})
      break
    }
  }
  return result
}
