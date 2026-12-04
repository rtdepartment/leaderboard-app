import { Barlow, Barlow_Condensed } from 'next/font/google'
import './leaderboard.css'

const barlow = Barlow({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-barlow' })
const barlowCondensed = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700', '800'], variable: '--font-barlow-condensed' })

export const metadata = {
  title: 'Strikers Table',
  description: 'Strikers Huntersville pickup soccer standings',
}

export const viewport = { themeColor: '#0B1020' }

export default function LeaderboardLayout({ children }) {
  return <div className={`${barlow.variable} ${barlowCondensed.variable}`}>{children}</div>
}
