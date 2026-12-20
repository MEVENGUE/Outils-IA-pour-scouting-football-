import {
  ChartNoAxesCombined, FileText, Globe2, FolderOpen, GitCompareArrows,
  Radar, Star, UserCircle, UserRound, type LucideIcon,
} from 'lucide-react'
import type { AppView } from '../types/player'

interface NavItem {
  id: AppView
  title: string
  icon: LucideIcon
  mobileLabel?: string
  group?: string
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'search', title: 'Explorer', icon: Radar, group: 'Recrutement' },
  { id: 'watchlist', title: 'Joueurs suivis', icon: Star, mobileLabel: 'Suivi' },
  { id: 'compare', title: 'Comparer', icon: GitCompareArrows },
  { id: 'dashboard', title: 'Fiche joueur', icon: UserRound, mobileLabel: 'Fiche' },
  { id: 'talent', title: 'Statistiques', icon: ChartNoAxesCombined, group: 'Analyse' },
  { id: 'globe', title: 'Carte 3D', icon: Globe2 },
  { id: 'reports', title: 'Rapports', icon: FileText },
  { id: 'documents', title: 'Documents', icon: FolderOpen },
  { id: 'author', title: 'À propos', icon: UserCircle, group: 'Plateforme' },
]

export const MOBILE_NAV_ITEMS = NAV_ITEMS.slice(0, 4)
