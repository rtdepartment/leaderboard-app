import Balancer from '../../team-builder/Balancer'

// Behind the admin password (proxy.js): adds rating estimates for newer
// players and saving the teams for game day.
export const metadata = { title: 'Strikers Team Balancer · Admin' }

export default function AdminTeamsPage() {
  return <Balancer admin />
}
