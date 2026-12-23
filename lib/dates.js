// Game dates are calendar days in Huntersville. toISOString() is a UTC day,
// which is already tomorrow after an evening game.
export const localToday = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

// Today when it is a game day (Tuesday or Thursday), otherwise the next one.
export function nextGameDay(now = new Date()) {
  const d = new Date(`${localToday(now)}T12:00:00Z`)
  while (![2, 4].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

const asDate = iso => new Date(`${iso}T12:00:00Z`)
const format = options => iso => asDate(iso).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
export const longDate = format({ weekday: 'short', month: 'short', day: 'numeric' })
export const shortDate = format({ month: 'short', day: 'numeric' })
export const fullDate = format({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
