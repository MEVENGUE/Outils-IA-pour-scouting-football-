import { locations } from './locations.ts'
import { normalize } from './profile.ts'

export type Location = { code: string, label: string, lat: number, lng: number }
const lookup = new Map<string, Location>()
for (const [code, lat, lng, label, ...aliases] of locations) {
  const location = { code, lat, lng, label }
  for (const key of [code, label, ...aliases]) lookup.set(normalize(key), location)
}

export function countryLocation(name?: string | null): Location | null {
  if (!name) return null
  for (const part of name.split(/[/;|,\n]/)) {
    const location = lookup.get(normalize(part))
    if (location) return location
  }
  return null
}
