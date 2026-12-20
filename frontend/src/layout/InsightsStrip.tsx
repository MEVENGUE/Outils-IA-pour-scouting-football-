import { useApp } from '../context/AppContext'
import './InsightsStrip.css'

export default function InsightsStrip() {
  const { activities } = useApp()
  const latest = activities[0]
  return (
    <div role="status" className="insights-strip">
      {latest && <span key={latest.id}>{latest.label} {latest.playerName}</span>}
    </div>
  )
}
