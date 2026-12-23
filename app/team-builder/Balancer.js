'use client'

import { useState, useEffect, useMemo } from 'react'
import { supabase } from '@/lib/supabase'
import { fetchAllTimeImpactRatings } from '@/lib/impactRating'
import { balanceTeams as splitTeams, ratingForBalancing, summarizeTeams } from '@/lib/teamBalancer'
import { adminApi } from '@/lib/adminApi'
import Flag from '@/lib/Flag'
import { BalanceCheck, Estimates, UseTeams } from './AdminTools'

// admin: adds the private parts (estimates, saving teams). Used by /admin/teams.
export default function Balancer({ admin = false }) {
  const [playerInput, setPlayerInput] = useState('')
  const [allPlayers, setAllPlayers] = useState([])
  const [playerStats, setPlayerStats] = useState([])
  const [matchedPlayers, setMatchedPlayers] = useState([])
  const [unmatchedNames, setUnmatchedNames] = useState([])
  const [teamA, setTeamA] = useState([]) // Black team
  const [teamB, setTeamB] = useState([]) // White team
  const [unassigned, setUnassigned] = useState([])
  const [loading, setLoading] = useState(true)
  const [balanceError, setBalanceError] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [showStats, setShowStats] = useState(true)
  const [draggedPlayer, setDraggedPlayer] = useState(null)
  const [estimates, setEstimates] = useState({}) // player id -> Vlad's estimate
  const [check, setCheck] = useState(null)
  const [balanceHistory, setBalanceHistory] = useState([])
  const [showHistory, setShowHistory] = useState(false)

  const fetchAllData = async () => {
    // Fetch all active players
    const { data: playersData, error: playersError } = await supabase
      .from('players')
      .select('*')
      .eq('is_active', true)
      .order('name')

    // Fetch player stats
    const { data: statsData, error: statsError } = await supabase
      .from('player_stats')
      .select('*')

    // Impact Rating over all seasons: the best predictor for balancing teams.
    let ratings = null
    try {
      ratings = await fetchAllTimeImpactRatings(supabase)
    } catch (error) {
      console.error('Error computing ratings:', error)
    }

    let privateOk = true
    if (admin) {
      try {
        const [mine, plans] = await Promise.all([adminApi('estimates'), adminApi('plans')])
        setEstimates(Object.fromEntries(mine.estimates.map(e => [e.player_id, Number(e.rating)])))
        setCheck(plans.check)
      } catch (error) {
        console.error('Error loading estimates:', error)
        privateOk = false
      }
    }

    if (!playersError && !statsError && ratings && privateOk) {
      setLoadError(null)
      setAllPlayers(playersData || [])
      const statsWithPower = (statsData || []).map(player => ({
        ...player,
        power_rating: ratings.get(player.player_id)?.rating ?? 50
      }))
      setPlayerStats(statsWithPower)
    } else {
      setLoadError('Could not load player ratings. Reload the page to try again.')
    }

    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once, after the page opens
    fetchAllData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Fuzzy matching function
  const fuzzyMatch = (input, target) => {
    const inputLower = input.toLowerCase().trim()
    const targetLower = target.toLowerCase()

    // Exact match
    if (inputLower === targetLower) return { match: true, score: 100 }

    // Starts with
    if (targetLower.startsWith(inputLower)) return { match: true, score: 90 }

    // Contains
    if (targetLower.includes(inputLower)) return { match: true, score: 80 }

    // First name match
    const targetFirstName = targetLower.split(' ')[0]
    if (targetFirstName === inputLower) return { match: true, score: 85 }

    // Levenshtein distance for typos (simple version)
    const distance = levenshteinDistance(inputLower, targetLower)
    if (distance <= 2 && inputLower.length > 3) return { match: true, score: 70 - distance * 10 }

    return { match: false, score: 0 }
  }

  const levenshteinDistance = (a, b) => {
    if (a.length === 0) return b.length
    if (b.length === 0) return a.length

    const matrix = []
    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i]
    }
    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1]
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          )
        }
      }
    }

    return matrix[b.length][a.length]
  }

  // Parse player names from textarea input
  const parsePlayerNames = () => {
    const lines = playerInput.split('\n')
    const names = []

    lines.forEach(line => {
      // Split by comma, tab, or multiple spaces
      const parts = line.split(/[,\t]|\s{2,}/).map(s => s.trim()).filter(s => s.length > 0)
      names.push(...parts)
    })

    return names.filter(name => name.length > 0)
  }

  // Match input names to database players
  const matchPlayers = () => {
    const inputNames = parsePlayerNames()
    const matched = []
    const unmatched = []
    const usedPlayerIds = new Set()

    inputNames.forEach(inputName => {
      let bestMatch = null
      let bestScore = 0

      allPlayers.forEach(player => {
        if (usedPlayerIds.has(player.id)) return

        const { match, score } = fuzzyMatch(inputName, player.name)
        if (match && score > bestScore) {
          bestScore = score
          bestMatch = player
        }
      })

      if (bestMatch && bestScore >= 50) {
        const stats = playerStats.find(s => s.player_id === bestMatch.id)
        matched.push(withEstimate({ ...bestMatch, stats: stats || null, inputName: inputName }))
        usedPlayerIds.add(bestMatch.id)
      } else {
        unmatched.push(inputName)
      }
    })

    setMatchedPlayers(matched)
    setUnmatchedNames(unmatched)
    setUnassigned(matched.map(p => p.id))
    setTeamA([])
    setTeamB([])
    setBalanceError(null)
  }

  // The rating used to make teams, with Vlad's estimate for a newer player.
  const withEstimate = (p, list = estimates) => {
    const site = p.stats?.power_rating ?? 50
    const games = p.stats?.games_played ?? 0
    const estimate = list[p.id] ?? null
    return { ...p, site_rating: site, estimate, power_rating: ratingForBalancing({ rating: site, games, estimate }) }
  }

  const estimateSaved = (playerId, rating) => {
    const next = { ...estimates, [playerId]: rating }
    setEstimates(next)
    setMatchedPlayers(prev => prev.map(p => withEstimate(p, next)))
  }

  // Shape the balancer and summary need: Impact Rating, games played, and the
  // player's team goals for/against per game (null when he has no games yet).
  const forBalancer = (playerId) => {
    const p = matchedPlayers.find(m => m.id === playerId)
    return {
      id: playerId,
      rating: p?.power_rating ?? 50,
      games: p?.stats?.games_played ?? 0,
      goalsFor: p?.stats?.avg_goals_for ?? null,
      goalsAgainst: p?.stats?.avg_goals_against ?? null,
    }
  }

  // Totals for whatever is on the two teams right now (auto or by hand).
  const balanceInfo = useMemo(() => {
    if (teamA.length === 0 && teamB.length === 0) return null
    const s = summarizeTeams(teamA.map(forBalancer), teamB.map(forBalancer))
    const r1 = x => Math.round(x * 10) / 10
    return {
      teamAAvg: r1(s.a.average),
      teamBAvg: r1(s.b.average),
      teamAOff: r1(s.a.goalsFor),
      teamBOff: r1(s.b.goalsFor),
      teamADef: r1(s.a.goalsAgainst),
      teamBDef: r1(s.b.goalsAgainst),
      ratingDiff: r1(s.ratingDiff),
      offDiff: r1(Math.abs(s.a.goalsFor - s.b.goalsFor)),
      defDiff: r1(Math.abs(s.a.goalsAgainst - s.b.goalsAgainst)),
      expectedMargin: Math.round(s.expectedMargin * 100) / 100,
      whiteMargin: s.favored === 'A' ? -s.expectedMargin : s.expectedMargin,
      favored: s.favored,
    }
    // forBalancer only reads matchedPlayers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamA, teamB, matchedPlayers])

  // Expected margins under a quarter goal count as fair.
  const FAIR_MARGIN = 0.25
  const favoredLabel = (favored) => favored === 'A' ? 'Black favored' : favored === 'B' ? 'White favored' : 'Even'

  // Checks every possible 6v6 split; among those nearly as fair as the best by
  // Impact Rating, picks the most even mix of newer and strong/weak players.
  const balanceTeams = () => {
    let split
    try {
      split = splitTeams(matchedPlayers.map(p => forBalancer(p.id)))
    } catch (error) {
      setBalanceError(error.message)
      return
    }
    setBalanceError(null)
    setTeamA(split.teamA)
    setTeamB(split.teamB)
    setUnassigned([])

    const s = summarizeTeams(split.teamA.map(forBalancer), split.teamB.map(forBalancer))
    const historyEntry = {
      timestamp: new Date().toISOString(),
      teamA: split.teamA.map(id => matchedPlayers.find(p => p.id === id)?.name),
      teamB: split.teamB.map(id => matchedPlayers.find(p => p.id === id)?.name),
      expectedMargin: Math.round(s.expectedMargin * 100) / 100,
    }
    setBalanceHistory(prev => [historyEntry, ...prev.slice(0, 9)])
  }

  // Drag and drop handlers
  const handleDragStart = (e, playerId, source) => {
    setDraggedPlayer({ id: playerId, source })
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleDrop = (e, target) => {
    e.preventDefault()
    if (!draggedPlayer) return

    const { id: playerId, source } = draggedPlayer
    if (source === target) return

    // Remove from source
    if (source === 'unassigned') {
      setUnassigned(prev => prev.filter(id => id !== playerId))
    } else if (source === 'teamA') {
      setTeamA(prev => prev.filter(id => id !== playerId))
    } else if (source === 'teamB') {
      setTeamB(prev => prev.filter(id => id !== playerId))
    }

    // Add to target
    if (target === 'unassigned') {
      setUnassigned(prev => [...prev, playerId])
    } else if (target === 'teamA') {
      setTeamA(prev => [...prev, playerId])
    } else if (target === 'teamB') {
      setTeamB(prev => [...prev, playerId])
    }

    setDraggedPlayer(null)
  }

  const movePlayer = (playerId, from, to) => {
    if (from === 'unassigned') {
      setUnassigned(prev => prev.filter(id => id !== playerId))
    } else if (from === 'teamA') {
      setTeamA(prev => prev.filter(id => id !== playerId))
    } else if (from === 'teamB') {
      setTeamB(prev => prev.filter(id => id !== playerId))
    }

    if (to === 'unassigned') {
      setUnassigned(prev => [...prev, playerId])
    } else if (to === 'teamA') {
      setTeamA(prev => [...prev, playerId])
    } else if (to === 'teamB') {
      setTeamB(prev => [...prev, playerId])
    }
  }

  // Swap teams entirely
  const swapTeams = () => {
    const tempA = [...teamA]
    setTeamA([...teamB])
    setTeamB(tempA)
  }

  // Reset everything
  const resetTeams = () => {
    setTeamA([])
    setTeamB([])
    setUnassigned(matchedPlayers.map(p => p.id))
    setBalanceError(null)
  }

  // Export teams as text
  const exportTeams = () => {
    const getPlayerNames = (teamIds) => {
      return teamIds.map(id => {
        const player = matchedPlayers.find(p => p.id === id)
        return player?.name || 'Unknown'
      }).join('\n')
    }

    const text = `⚫ BLACK TEAM

${getPlayerNames(teamA) || 'No players'}

⚪ WHITE TEAM

${getPlayerNames(teamB) || 'No players'}`

    navigator.clipboard.writeText(text).then(() => {
      alert('Teams copied to clipboard!')
    })
  }

  // Player card component matching premium aesthetic
  const playerCard = (playerId, source) => {
    const player = matchedPlayers.find(p => p.id === playerId)
    if (!player) return null

    const getPowerColor = (power) => {
      if (power >= 70) return '#22c55e' // Green
      if (power >= 50) return '#eab308' // Yellow
      return '#ef4444' // Red
    }

    const off = player.stats?.avg_goals_for ?? null
    const def = player.stats?.avg_goals_against ?? null

    return (
      <div
        key={playerId}
        draggable="true"
        onDragStart={(e) => handleDragStart(e, playerId, source)}
        onDragEnd={() => setDraggedPlayer(null)}
        className="group relative"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '10px 14px',
          margin: '4px 0',
          background: 'linear-gradient(135deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.02) 100%)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '8px',
          cursor: 'grab',
          userSelect: 'none',
          transition: 'all 0.2s ease'
        }}
        onMouseOver={(e) => {
          e.currentTarget.style.background = 'linear-gradient(135deg, rgba(251,191,36,0.1) 0%, rgba(251,191,36,0.05) 100%)'
          e.currentTarget.style.borderColor = 'rgba(251,191,36,0.3)'
        }}
        onMouseOut={(e) => {
          e.currentTarget.style.background = 'linear-gradient(135deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.02) 100%)'
          e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'
        }}
      >
        <Flag code={player.country} width={20} reserve />
        <span className="flex-1 text-white font-medium">{player.name}</span>

        {showStats && (
          <div className="flex items-center gap-2">
            {off !== null && def !== null && (
              <div className="flex items-center gap-1 text-xs">
                <span style={{ color: '#22c55e' }} title="Goals his teams score per game (not adjusted for teammates)">
                  {off.toFixed(1)}
                </span>
                <span className="text-neutral-600">/</span>
                <span style={{ color: '#ef4444' }} title="Goals his teams concede per game (not adjusted for teammates)">
                  {def.toFixed(1)}
                </span>
              </div>
            )}
            <span
              className="text-sm font-bold px-2 py-0.5 rounded"
              title={player.power_rating !== player.site_rating ? 'Your estimate' : 'Impact Rating: 50 is average, +40 is one extra goal per game'}
              style={{
                color: getPowerColor(player.power_rating),
                background: `${getPowerColor(player.power_rating)}20`
              }}
            >
              {player.power_rating}{player.power_rating !== player.site_rating && '*'}
            </span>
          </div>
        )}

        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {source === 'unassigned' && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  movePlayer(playerId, source, 'teamA')
                }}
                className="w-6 h-6 rounded flex items-center justify-center text-xs hover:bg-white/10"
                style={{ color: '#a3a3a3' }}
                title="Move to Black Team"
              >
                B
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  movePlayer(playerId, source, 'teamB')
                }}
                className="w-6 h-6 rounded flex items-center justify-center text-xs hover:bg-white/10"
                style={{ color: '#f5f5f5' }}
                title="Move to White Team"
              >
                W
              </button>
            </>
          )}

          {source === 'teamA' && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  movePlayer(playerId, source, 'teamB')
                }}
                className="w-6 h-6 rounded flex items-center justify-center text-xs hover:bg-white/10"
                style={{ color: '#fbbf24' }}
                title="Swap to White Team"
              >
                ⇄
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  movePlayer(playerId, source, 'unassigned')
                }}
                className="w-6 h-6 rounded flex items-center justify-center text-xs hover:bg-white/10"
                style={{ color: '#ef4444' }}
                title="Remove"
              >
                ×
              </button>
            </>
          )}

          {source === 'teamB' && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  movePlayer(playerId, source, 'teamA')
                }}
                className="w-6 h-6 rounded flex items-center justify-center text-xs hover:bg-white/10"
                style={{ color: '#fbbf24' }}
                title="Swap to Black Team"
              >
                ⇄
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  movePlayer(playerId, source, 'unassigned')
                }}
                className="w-6 h-6 rounded flex items-center justify-center text-xs hover:bg-white/10"
                style={{ color: '#ef4444' }}
                title="Remove"
              >
                ×
              </button>
            </>
          )}
        </div>
      </div>
    )
  }

  // Team panel component
  const teamPanel = ({ title, teamIds, teamKey, color, avg, off, def }) => (
    <div
      onDragOver={handleDragOver}
      onDrop={(e) => handleDrop(e, teamKey)}
      className="flex-1 min-h-[300px] rounded-xl p-4"
      style={{
        background: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 100%)',
        border: '1px solid rgba(255,255,255,0.1)'
      }}
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div
            className="w-4 h-4 rounded-full"
            style={{ background: color }}
          />
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          <span className="text-sm text-neutral-400">({teamIds.length})</span>
        </div>
        {balanceInfo && (
          <div className="text-right">
            <div className="text-sm font-bold" style={{ color: '#fbbf24' }} title="Average Impact Rating">
              AVG {avg}
            </div>
            <div className="flex items-center justify-end gap-2 text-xs mt-1">
              <span style={{ color: '#22c55e' }} title="Team goals scored per game, added up">GF {off}</span>
              <span className="text-neutral-600">/</span>
              <span style={{ color: '#ef4444' }} title="Team goals conceded per game, added up">GA {def}</span>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-1">
        {teamIds.map(id => playerCard(id, teamKey))}
        {teamIds.length === 0 && (
          <div className="text-center py-8 text-neutral-500 text-sm">
            Drag players here or use auto-balance
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen" style={{ background: '#09090b' }}>
      {/* Header */}
      <div className="border-b" style={{ borderColor: 'rgba(255,255,255,0.1)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <div className="w-2 h-2 rounded-full" style={{ background: '#fbbf24' }} />
                <span className="text-xs font-semibold tracking-widest" style={{ color: '#fbbf24' }}>
                  STRIKERS
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white">
                Team Balancer
              </h1>
              <p className="text-sm text-neutral-400 mt-1">
                Fair 6v6 teams from the Impact Rating
              </p>
            </div>
            <a
              href={admin ? '/admin' : '/leaderboard'}
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{
                background: 'rgba(255,255,255,0.05)',
                color: '#a3a3a3',
                border: '1px solid rgba(255,255,255,0.1)'
              }}
            >
              {admin ? '← Admin' : '← Leaderboard'}
            </a>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <div className="text-center py-20">
            <div className="inline-block w-8 h-8 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: '#fbbf24', borderTopColor: 'transparent' }} />
            <p className="text-neutral-400 mt-4">Loading player data...</p>
          </div>
        ) : loadError ? (
          <div className="text-center py-20">
            <p className="text-red-300">{loadError}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Panel - Input */}
            <div className="lg:col-span-1">
              <div
                className="rounded-xl p-5"
                style={{
                  background: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 100%)',
                  border: '1px solid rgba(255,255,255,0.1)'
                }}
              >
                <h2 className="text-lg font-semibold text-white mb-4">Player Input</h2>

                <textarea
                  value={playerInput}
                  onChange={(e) => setPlayerInput(e.target.value)}
                  placeholder="Paste player names here (one per line, or comma-separated)&#10;&#10;Examples:&#10;John, Mike, Sarah&#10;Alex&#10;Chris"
                  className="w-full h-48 px-4 py-3 rounded-lg text-sm resize-none focus:outline-none focus:ring-2"
                  style={{
                    background: 'rgba(0,0,0,0.3)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: '#fff'
                  }}
                />

                <button
                  onClick={matchPlayers}
                  disabled={!playerInput.trim()}
                  className="w-full mt-4 py-3 rounded-lg font-semibold text-sm transition-all disabled:opacity-50"
                  style={{
                    background: playerInput.trim() ? 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)' : 'rgba(255,255,255,0.1)',
                    color: playerInput.trim() ? '#000' : '#666'
                  }}
                >
                  Match Players
                </button>

                {unmatchedNames.length > 0 && (
                  <div className="mt-4 p-3 rounded-lg" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)' }}>
                    <p className="text-sm font-medium text-red-400 mb-2">Unmatched names:</p>
                    <p className="text-xs text-red-300">{unmatchedNames.join(', ')}</p>
                  </div>
                )}

                {matchedPlayers.length > 0 && (
                  <div className="mt-4 p-3 rounded-lg" style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)' }}>
                    <p className="text-sm font-medium text-green-400">
                      {matchedPlayers.length} players matched
                    </p>
                  </div>
                )}

                {/* Options */}
                <div className="mt-6 space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showStats}
                      onChange={(e) => setShowStats(e.target.checked)}
                      className="w-4 h-4 rounded"
                    />
                    <span className="text-sm text-neutral-300">Show ratings</span>
                  </label>
                </div>

                {/* History */}
                {balanceHistory.length > 0 && (
                  <div className="mt-6">
                    <button
                      onClick={() => setShowHistory(!showHistory)}
                      className="flex items-center gap-2 text-sm text-neutral-400 hover:text-white transition-colors"
                    >
                      <span>{showHistory ? '▼' : '▶'}</span>
                      Recent Balances ({balanceHistory.length})
                    </button>

                    {showHistory && (
                      <div className="mt-3 space-y-2 max-h-48 overflow-y-auto">
                        {balanceHistory.map((entry, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded text-xs"
                            style={{ background: 'rgba(255,255,255,0.03)' }}
                          >
                            <div className="flex justify-between text-neutral-400 mb-1">
                              <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                              <span style={{ color: entry.expectedMargin < FAIR_MARGIN ? '#22c55e' : '#eab308' }}>
                                {entry.expectedMargin.toFixed(2)} goals
                              </span>
                            </div>
                            <div className="text-neutral-300">
                              B: {entry.teamA?.slice(0, 3).join(', ')}{entry.teamA?.length > 3 ? '...' : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              {admin && <Estimates players={matchedPlayers} onSaved={estimateSaved} />}
              {admin && <BalanceCheck check={check} />}
            </div>

            {/* Right Panel - Teams */}
            <div className="lg:col-span-2 space-y-6">
              {/* Action Bar */}
              {matchedPlayers.length > 0 && (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={balanceTeams}
                    className="px-5 py-2.5 rounded-lg font-semibold text-sm transition-all"
                    style={{
                      background: 'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)',
                      color: '#000'
                    }}
                  >
                    Auto-Balance Teams
                  </button>

                  <button
                    onClick={swapTeams}
                    disabled={teamA.length === 0 && teamB.length === 0}
                    className="px-4 py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                    style={{
                      background: 'rgba(255,255,255,0.05)',
                      color: '#a3a3a3',
                      border: '1px solid rgba(255,255,255,0.1)'
                    }}
                  >
                    Swap Teams
                  </button>

                  <button
                    onClick={resetTeams}
                    className="px-4 py-2.5 rounded-lg text-sm font-medium transition-colors"
                    style={{
                      background: 'rgba(255,255,255,0.05)',
                      color: '#a3a3a3',
                      border: '1px solid rgba(255,255,255,0.1)'
                    }}
                  >
                    Reset
                  </button>

                  {balanceInfo && (
                    <button
                      onClick={exportTeams}
                      className="px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ml-auto"
                      style={{
                        background: 'rgba(34,197,94,0.1)',
                        color: '#22c55e',
                        border: '1px solid rgba(34,197,94,0.3)'
                      }}
                    >
                      Copy to Clipboard
                    </button>
                  )}
                </div>
              )}

              {balanceError && (
                <div className="p-3 rounded-lg" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)' }}>
                  <p className="text-sm text-red-300">{balanceError}</p>
                </div>
              )}

              {/* Expected margin */}
              {balanceInfo && (() => {
                const fair = balanceInfo.expectedMargin < FAIR_MARGIN
                return (
                <div
                  className="rounded-xl p-4"
                  style={{
                    background: fair
                      ? 'linear-gradient(135deg, rgba(34,197,94,0.1) 0%, transparent 100%)'
                      : 'linear-gradient(135deg, rgba(234,179,8,0.1) 0%, transparent 100%)',
                    border: `1px solid ${fair ? 'rgba(34,197,94,0.3)' : 'rgba(234,179,8,0.3)'}`
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-sm text-neutral-400">Expected margin</span>
                      <div
                        className="text-3xl font-bold"
                        style={{ color: fair ? '#22c55e' : '#eab308' }}
                      >
                        {balanceInfo.expectedMargin.toFixed(2)} goals
                      </div>
                      <div className="text-xs text-neutral-400 mt-1">
                        {favoredLabel(balanceInfo.favored)}
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <div className="text-neutral-400">
                        Teams: {teamA.length} vs {teamB.length}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/10">
                    <div className="flex items-center gap-4 text-xs">
                      <div title="Gap in Impact Rating points (40 points = 1 goal)">
                        <span className="text-neutral-500">IMPACT </span>
                        <span className="text-white font-medium">{balanceInfo.ratingDiff}</span>
                      </div>
                      <div title="Gap in team goals scored per game">
                        <span style={{ color: '#22c55e' }}>GF </span>
                        <span className="text-white font-medium">{balanceInfo.offDiff}</span>
                      </div>
                      <div title="Gap in team goals conceded per game">
                        <span style={{ color: '#ef4444' }}>GA </span>
                        <span className="text-white font-medium">{balanceInfo.defDiff}</span>
                      </div>
                    </div>
                    <div className="text-xs text-neutral-500">
                      difference between teams
                    </div>
                  </div>
                </div>
                )
              })()}

              {admin && balanceInfo && <UseTeams whiteIds={teamB} blackIds={teamA} expectedMargin={balanceInfo.whiteMargin} />}

              {/* Unassigned Players */}
              {unassigned.length > 0 && (
                <div
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, 'unassigned')}
                  className="rounded-xl p-4"
                  style={{
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.02) 0%, transparent 100%)',
                    border: '1px dashed rgba(255,255,255,0.1)'
                  }}
                >
                  <h3 className="text-sm font-medium text-neutral-400 mb-3">
                    Unassigned ({unassigned.length})
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {unassigned.map(id => (
                      <div key={id} className="flex-shrink-0">
                        {playerCard(id, 'unassigned')}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Team Panels */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {teamPanel({
                  title: 'Black Team', teamIds: teamA, teamKey: 'teamA', color: '#525252',
                  avg: balanceInfo?.teamAAvg, off: balanceInfo?.teamAOff, def: balanceInfo?.teamADef,
                })}
                {teamPanel({
                  title: 'White Team', teamIds: teamB, teamKey: 'teamB', color: '#f5f5f5',
                  avg: balanceInfo?.teamBAvg, off: balanceInfo?.teamBOff, def: balanceInfo?.teamBDef,
                })}
              </div>

              {/* Empty State */}
              {matchedPlayers.length === 0 && (
                <div
                  className="rounded-xl p-12 text-center"
                  style={{
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.02) 0%, transparent 100%)',
                    border: '1px dashed rgba(255,255,255,0.1)'
                  }}
                >
                  <div className="text-4xl mb-4">⚽</div>
                  <h3 className="text-lg font-semibold text-white mb-2">No Players Yet</h3>
                  <p className="text-sm text-neutral-400 max-w-md mx-auto">
                    Paste player names in the input box on the left, then click Match Players to find them in the database.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Tips */}
      <div
        className="sm:hidden fixed bottom-0 left-0 right-0 px-4 py-3 text-center text-xs"
        style={{
          background: 'linear-gradient(to top, #09090b 0%, transparent 100%)',
          color: '#737373'
        }}
      >
        Tap and hold to drag players between teams
      </div>
    </div>
  )
}
