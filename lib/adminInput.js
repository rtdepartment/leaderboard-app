// Checks for everything the admin pages send. Each function returns clean values
// or throws an InputError whose message is shown to the admin.
export class InputError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

export const TEAM_SIZE = 6

const isId = v => Number.isInteger(v) && v > 0

export function cleanId(v, what = 'player') {
  if (!isId(v)) throw new InputError(`Unknown ${what}`)
  return v
}

export function cleanDate(v) {
  const ok = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  const d = ok ? new Date(`${v}T12:00:00Z`) : null
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new InputError('Enter a valid game date')
  return v
}

export function cleanScore(v, team) {
  if (!Number.isInteger(v) || v < 0 || v > 99) throw new InputError(`Enter a valid score for ${team}`)
  return v
}

export function cleanTeams(whiteIds, blackIds) {
  for (const [ids, team] of [[whiteIds, 'White'], [blackIds, 'Black']]) {
    if (!Array.isArray(ids) || ids.length !== TEAM_SIZE || !ids.every(isId)) {
      throw new InputError(`${team} must have exactly ${TEAM_SIZE} players`)
    }
  }
  if (new Set([...whiteIds, ...blackIds]).size !== TEAM_SIZE * 2) throw new InputError('A player is listed twice')
  return { whiteIds, blackIds }
}

export function cleanName(v) {
  const name = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
  if (!name || name.length > 40) throw new InputError('Enter a player name (up to 40 letters)')
  return name
}

export function cleanCountry(v) {
  if (v == null || v === '') return null
  if (typeof v !== 'string' || !/^[A-Z]{2,10}$/.test(v)) throw new InputError('Unknown country')
  return v
}

// A rating guess, or null to go back to the site's rating.
export function cleanEstimate(v) {
  if (v == null) return null
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) throw new InputError('Estimates go from 0 to 100')
  return Math.round(v * 10) / 10
}

// Expected result in goals, White minus Black.
export function cleanMargin(v) {
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 50) throw new InputError('Unknown expected margin')
  return Math.round(v * 100) / 100 || 0
}
