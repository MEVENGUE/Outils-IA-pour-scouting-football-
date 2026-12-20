const production = 'https://outils-ia-pour-scouting-football-production.up.railway.app'
export const API_URL = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://127.0.0.1:8000' : production)).replace(/\/+$/, '')
