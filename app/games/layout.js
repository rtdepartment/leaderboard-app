import MatchdayLayout, { metadata as table } from '../leaderboard/layout'

export { viewport } from '../leaderboard/layout'

export const metadata = {
  metadataBase: table.metadataBase,
  title: 'Strikers Games',
  description: 'Every Strikers pickup result',
  openGraph: { title: 'Strikers Games', siteName: 'Strikers', type: 'website', images: '/leaderboard/opengraph-image' },
  twitter: { card: 'summary_large_image' },
}

export default MatchdayLayout
