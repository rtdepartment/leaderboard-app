import Link from 'next/link'

// Parts shared by the leaderboard, game and player pages.
export function Shirt({ dark }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M8 3 4 5.5 2 10l3.2 1.4L6 10v11h12V10l.8 1.4L22 10l-2-4.5L16 3c-.6 1.4-2.1 2.4-4 2.4S8.6 4.4 8 3Z"
        fill={dark ? '#05070D' : '#F5F7FA'} stroke={dark ? '#AAB5C7' : '#F5F7FA'}
        strokeWidth="1.5" strokeLinejoin="round"
      />
    </svg>
  )
}

export function Page({ title, sub, children }) {
  return (
    <div className="mdb">
      <div className="wrap narrow">
        <header className="phead">
          <nav aria-label="Site">
            <Link href="/leaderboard">Table</Link>
            <Link href="/games">Games</Link>
            <Link href="/team-builder">Team Balancer</Link>
          </nav>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </header>
        <main>{children}</main>
      </div>
    </div>
  )
}

export function Score({ white, black }) {
  return (
    <div className="score">
      <span className="team"><Shirt />White</span>
      <span className={white >= black ? 'hi' : 'lo'}>{white}</span>
      <span className="dash">–</span>
      <span className={black >= white ? 'hi' : 'lo'}>{black}</span>
      <span className="team">Black<Shirt dark /></span>
    </div>
  )
}

export function Change({ value }) {
  if (value == null) return <span className="chg">New</span>
  return <span className={`chg ${value > 0 ? 'up' : value < 0 ? 'dn' : ''}`}>{value > 0 ? '+' : ''}{value.toFixed(1)}</span>
}
