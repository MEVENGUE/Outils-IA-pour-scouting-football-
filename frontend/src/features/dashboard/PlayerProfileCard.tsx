import { useState, type ReactNode } from 'react'
import { ArrowUpRight, CalendarDays, Shield } from 'lucide-react'
import type { Player } from '../../types/player'
import { getInitials } from '../../utils/storage'
import { fieldText, MISSING } from '../../utils/typography'
import { countryName, formatDate, formatValue, positionName } from '../../utils/profile'
import { transfermarktProfile } from './notes'
import './PlayerProfileCard.css'

export default function PlayerProfileCard({ player, children }: { player: Player; children: ReactNode }) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const photo = player.image_url
  const source = transfermarktProfile(player.source_transfermarkt)
  const date = formatDate(player.updated_at || player.created_at)
  const metrics = [
    ['Poste', positionName(player)],
    ['Nationalité', countryName(player.nationality)],
    ['Âge', player.age && player.age > 0 ? player.age + ' ans' : null],
    ['Taille', player.height],
    ['Poids', player.weight],
    ['Fin de contrat', player.contract_expires],
  ].filter(([, value]) => fieldText(value) !== MISSING)

  return (
    <section className="player-profile card" aria-labelledby="profile-name">
      <div className="player-summary">
        <div className="player-portrait" aria-hidden>
          {photo && /^https:\/\//i.test(photo) && photo !== failedUrl
            ? <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(photo)} />
            : <span>{getInitials(player.name)}</span>}
        </div>
        <div className="player-identity">
          <span className="player-caption">Fiche joueur</span>
          <h2 id="profile-name">{player.name}</h2>
          {player.current_club && <p><Shield size={16} aria-hidden /> {player.current_club}</p>}
        </div>
        {player.market_value && (
          <div className="player-market">
            <span>Valeur estimée</span>
            <strong>{formatValue(player.market_value)}</strong>
          </div>
        )}
        <div className="player-tools">{children}</div>
      </div>
      {metrics.length > 0 && (
        <dl className="player-attributes">
          {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      )}
      <footer>
        <span><CalendarDays size={15} aria-hidden /> {date === MISSING ? 'Fiche non datée' : 'Données du ' + date}</span>
        {source && (
          <a href={source.href} target="_blank" rel="noopener noreferrer">
            Voir sur Transfermarkt <ArrowUpRight size={14} aria-hidden />
          </a>
        )}
      </footer>
    </section>
  )
}
