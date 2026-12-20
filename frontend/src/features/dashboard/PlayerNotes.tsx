import { useState } from 'react'
import { NotebookPen } from 'lucide-react'
import type { Player } from '../../types/player'
import { getPlayerNote, savePlayerNote } from './notes'

export default function PlayerNotes({ player, storageKey }: { player: Player; storageKey: string }) {
  const [note, setNote] = useState(() => getPlayerNote(player))
  const [failed, setFailed] = useState(false)

  function update(value: string) {
    setNote(value)
    setFailed(!savePlayerNote(storageKey, value))
  }

  return (
    <section className="card scout-notes">
      <h3><NotebookPen size={19} aria-hidden /> <label htmlFor="scout-observations">Notes d’observation</label></h3>
      <textarea
        id="scout-observations"
        aria-describedby="scout-save-status"
        className="input"
        value={note}
        onChange={event => update(event.target.value)}
        placeholder="Points forts, séquences à revoir, prochains matchs à observer…"
        rows={5}
        maxLength={4000}
      />
      <small id="scout-save-status" role="status" className={failed ? 'save-failed' : undefined}>
        {failed
          ? 'Enregistrement local impossible. Copiez le texte avant de quitter la fiche.'
          : note.trim() ? 'Notes enregistrées sur ce navigateur uniquement.' : 'Enregistrement automatique sur ce navigateur uniquement.'}
      </small>
    </section>
  )
}
