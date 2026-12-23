/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      { source: '/', destination: '/leaderboard', permanent: false },
      // Its player and country tools are all on /admin.
      { source: '/admin/players', destination: '/admin', permanent: false },
    ]
  },
}

export default nextConfig
