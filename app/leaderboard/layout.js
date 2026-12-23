import { Barlow, Barlow_Condensed } from 'next/font/google'
import './leaderboard.css'
import './pages.css'

const barlow = Barlow({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-barlow' })
const barlowCondensed = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700', '800'], variable: '--font-barlow-condensed' })

export const metadata = {
  metadataBase: new URL('https://vladdystrikers.vercel.app'),
  title: 'Strikers Table',
  description: 'Strikers Huntersville pickup soccer standings',
  openGraph: {
    title: 'Strikers Table',
    description: 'Live standings, ratings and every result. Find your name.',
    url: '/leaderboard',
    siteName: 'Strikers',
    type: 'website',
  },
  twitter: { card: 'summary_large_image' },
}

export const viewport = { themeColor: '#0B1020' }

export default function LeaderboardLayout({ children }) {
  return <div className={`${barlow.variable} ${barlowCondensed.variable}`}>{children}</div>
}
