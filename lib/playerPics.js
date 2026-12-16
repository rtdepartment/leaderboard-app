// Custom player pictures (public/players, 256px square JPGs), keyed by player id.
// A player with a picture shows it in the leaderboard instead of the flag.
const PICS = {
  59: 'dank-bowls.jpg', // dank bowls
}

export function picSrc(playerId) {
  const file = PICS[playerId]
  return file ? `/players/${file}` : null
}

export const PIC_FILES = Object.values(PICS)
