'use client'

import { useState, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'

export default function TeamBuilderPage() {
  const [playerInput, setPlayerInput] = useState('')
  const [allPlayers, setAllPlayers] = useState([])
  const [playerStats, setPlayerStats] = useState([])
  const [matchedPlayers, setMatchedPlayers] = useState([])
  const [unmatchedNames, setUnmatchedNames] = useState([])
  const [teamA, setTeamA] = useState([]) // Black team
  const [teamB, setTeamB] = useState([]) // White team
  const [unassigned, setUnassigned] = useState([])
  const [loading, setLoading] = useState(true)
  const [balanceInfo, setBalanceInfo] = useState(null)
  const [teamSize, setTeamSize] = useState(6)
  const [showStats, setShowStats] = useState(true)
  const [draggedPlayer, setDraggedPlayer] = useState(null)
  const [mounted, setMounted] = useState(false)
  const [balanceHistory, setBalanceHistory] = useState([])
  const [showHistory, setShowHistory] = useState(false)

  useEffect(() => {
    setMounted(true)
    fetchAllData()
  }, [])

  const fetchAllData = async () => {
    setLoading(true)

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

    if (!playersError && !statsError) {
      setAllPlayers(playersData || [])
      // Calculate power rating for each player
      const statsWithPower = (statsData || []).map(player => ({
        ...player,
        power_rating: calculatePowerRating(player)
      }))
      setPlayerStats(statsWithPower)
    }

    setLoading(false)
  }

  const calculatePowerRating = (player) => {
    const GP = player.games_played || 0
    const NET = player.avg_goal_diff || 0
    const WIN_PCT = player.win_percentage || 0

    // Bayesian prior: assume K games of average performance
    // This regresses small samples toward the mean
    const K = 8

    // Regressed stats (pulled toward average for small samples)
    const adjNET = (NET * GP) / (GP + K)
    const adjWinPct = ((WIN_PCT * GP) + (50 * K)) / (GP + K)

    // SKILL (0-70): Based on regressed NET rating
    const skillScore = Math.max(0, Math.min(70, 35 + (adjNET * 17.5)))

    // WIN IMPACT (0-20): Regressed win% above baseline
    const winScore = Math.max(0, Math.min(20, (adjWinPct - 30) * 0.5))

    // CONFIDENCE (0-10): Sample size confidence
    const confidence = (GP / (GP + K)) * 10

    return Math.round((skillScore + winScore + confidence) * 10) / 10
  }

  const getCountryFlag = (countryCode) => {
    if (!countryCode || countryCode.length !== 2) return ''
    const codePoints = [...countryCode.toUpperCase()].map(
      char => 127397 + char.charCodeAt(0)
    )
    return String.fromCodePoint(...codePoints)
  }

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
        matched.push({
          ...bestMatch,
          stats: stats || null,
          power_rating: stats?.power_rating || 50, // Default to 50 if no stats
          inputName: inputName
        })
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
    setBalanceInfo(null)
  }

  // Calculate player style score (-1 = defensive, +1 = offensive)
  const calculateStyle = (off, def) => {
    if (off === null || def === null) return 0
    return (off - def) / (off + def + 0.1)
  }

  // Multi-dimensional team balancing algorithm
  const balanceTeams = () => {
    if (matchedPlayers.length < 2) return

    const players = matchedPlayers.map(p => ({
      id: p.id,
      power: p.power_rating,
      off: p.stats?.avg_goals_for ?? 2.5,
      def: p.stats?.avg_goals_against ?? 2.5,
      style: calculateStyle(p.stats?.avg_goals_for ?? null, p.stats?.avg_goals_against ?? null)
    }))

    const totalPlayers = players.length
    const teamSizeA = Math.ceil(totalPlayers / 2)
    const teamSizeB = Math.floor(totalPlayers / 2)

    // Helper functions for team stats
    const getTeamStats = (teamIds) => {
      const teamPlayers = teamIds.map(id => players.find(p => p.id === id))
      return {
        power: teamPlayers.reduce((sum, p) => sum + p.power, 0),
        off: teamPlayers.reduce((sum, p) => sum + p.off, 0),
        def: teamPlayers.reduce((sum, p) => sum + p.def, 0),
        avgStyle: teamPlayers.length > 0
          ? teamPlayers.reduce((sum, p) => sum + p.style, 0) / teamPlayers.length
          : 0
      }
    }

    // Calculate balance cost (lower is better)
    const getBalanceCost = (teamAIds, teamBIds) => {
      const statsA = getTeamStats(teamAIds)
      const statsB = getTeamStats(teamBIds)

      const powerDiff = Math.abs(statsA.power - statsB.power)
      const offDiff = Math.abs(statsA.off - statsB.off)
      const defDiff = Math.abs(statsA.def - statsB.def)
      const styleDiff = Math.abs(statsA.avgStyle - statsB.avgStyle)

      // Weighted cost: power matters most, then style, then off/def
      return powerDiff * 1.0 + styleDiff * 40 + offDiff * 3 + defDiff * 3
    }

    // Sort players by power rating (descending)
    const sortedPlayers = [...players].sort((a, b) => b.power - a.power)

    // Initial assignment using snake draft
    let teamAPlayers = []
    let teamBPlayers = []

    sortedPlayers.forEach((player, index) => {
      if (index < 4) {
        // Snake draft for first 4: 1-2-2-1
        if (index === 0 || index === 3) {
          teamAPlayers.push(player.id)
        } else {
          teamBPlayers.push(player.id)
        }
      } else {
        // Greedy: assign to team with lower power, respecting size limits
        const canAddToA = teamAPlayers.length < teamSizeA
        const canAddToB = teamBPlayers.length < teamSizeB
        const statsA = getTeamStats(teamAPlayers)
        const statsB = getTeamStats(teamBPlayers)

        if (canAddToA && canAddToB) {
          if (statsA.power <= statsB.power) {
            teamAPlayers.push(player.id)
          } else {
            teamBPlayers.push(player.id)
          }
        } else if (canAddToA) {
          teamAPlayers.push(player.id)
        } else if (canAddToB) {
          teamBPlayers.push(player.id)
        }
      }
    })

    // Local search optimization - try swaps to minimize balance cost
    let improved = true
    let iterations = 0
    const maxIterations = 100 // Prevent infinite loops

    while (improved && iterations < maxIterations) {
      improved = false
      iterations++
      const currentCost = getBalanceCost(teamAPlayers, teamBPlayers)

      for (let i = 0; i < teamAPlayers.length; i++) {
        for (let j = 0; j < teamBPlayers.length; j++) {
          // Try swapping players
          const newTeamA = [...teamAPlayers]
          const newTeamB = [...teamBPlayers]
          const tempId = newTeamA[i]
          newTeamA[i] = newTeamB[j]
          newTeamB[j] = tempId

          const newCost = getBalanceCost(newTeamA, newTeamB)

          if (newCost < currentCost - 0.01) {
            teamAPlayers = newTeamA
            teamBPlayers = newTeamB
            improved = true
            break
          }
        }
        if (improved) break
      }
    }

    setTeamA(teamAPlayers)
    setTeamB(teamBPlayers)
    setUnassigned([])

    // Calculate final balance info
    const statsA = getTeamStats(teamAPlayers)
    const statsB = getTeamStats(teamBPlayers)
    const powerDiff = Math.abs(statsA.power - statsB.power)
    const offDiff = Math.abs(statsA.off - statsB.off)
    const defDiff = Math.abs(statsA.def - statsB.def)

    // Balance score considers power (60%), off (20%), def (20%)
    const powerScore = Math.max(0, 100 - powerDiff * 2)
    const offScore = Math.max(0, 100 - offDiff * 10)
    const defScore = Math.max(0, 100 - defDiff * 10)
    const balanceScore = powerScore * 0.6 + offScore * 0.2 + defScore * 0.2

    setBalanceInfo({
      teamATotal: Math.round(statsA.power * 10) / 10,
      teamBTotal: Math.round(statsB.power * 10) / 10,
      teamAAvg: Math.round((statsA.power / teamAPlayers.length) * 10) / 10,
      teamBAvg: Math.round((statsB.power / teamBPlayers.length) * 10) / 10,
      teamAOff: Math.round(statsA.off * 10) / 10,
      teamBOff: Math.round(statsB.off * 10) / 10,
      teamADef: Math.round(statsA.def * 10) / 10,
      teamBDef: Math.round(statsB.def * 10) / 10,
      powerDiff: Math.round(powerDiff * 10) / 10,
      offDiff: Math.round(offDiff * 10) / 10,
      defDiff: Math.round(defDiff * 10) / 10,
      balanceScore: Math.round(balanceScore)
    })

    // Add to history
    const historyEntry = {
      timestamp: new Date().toISOString(),
      teamA: teamAPlayers.map(id => matchedPlayers.find(p => p.id === id)?.name),
      teamB: teamBPlayers.map(id => matchedPlayers.find(p => p.id === id)?.name),
      balanceScore: Math.round(balanceScore)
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
    recalculateBalance()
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

    // Recalculate after state updates
    setTimeout(recalculateBalance, 0)
  }

  const recalculateBalance = () => {
    setTimeout(() => {
      const getTeamStats = (teamIds) => {
        let power = 0, off = 0, def = 0
        teamIds.forEach(id => {
          const player = matchedPlayers.find(p => p.id === id)
          power += player?.power_rating || 50
          off += player?.stats?.avg_goals_for ?? 2.5
          def += player?.stats?.avg_goals_against ?? 2.5
        })
        return { power, off, def }
      }

      const statsA = getTeamStats(teamA)
      const statsB = getTeamStats(teamB)
      const powerDiff = Math.abs(statsA.power - statsB.power)
      const offDiff = Math.abs(statsA.off - statsB.off)
      const defDiff = Math.abs(statsA.def - statsB.def)

      // Balance score considers power (60%), off (20%), def (20%)
      const powerScore = Math.max(0, 100 - powerDiff * 2)
      const offScore = Math.max(0, 100 - offDiff * 10)
      const defScore = Math.max(0, 100 - defDiff * 10)
      const balanceScore = powerScore * 0.6 + offScore * 0.2 + defScore * 0.2

      if (teamA.length > 0 || teamB.length > 0) {
        setBalanceInfo({
          teamATotal: Math.round(statsA.power * 10) / 10,
          teamBTotal: Math.round(statsB.power * 10) / 10,
          teamAAvg: teamA.length > 0 ? Math.round((statsA.power / teamA.length) * 10) / 10 : 0,
          teamBAvg: teamB.length > 0 ? Math.round((statsB.power / teamB.length) * 10) / 10 : 0,
          teamAOff: Math.round(statsA.off * 10) / 10,
          teamBOff: Math.round(statsB.off * 10) / 10,
          teamADef: Math.round(statsA.def * 10) / 10,
          teamBDef: Math.round(statsB.def * 10) / 10,
          powerDiff: Math.round(powerDiff * 10) / 10,
          offDiff: Math.round(offDiff * 10) / 10,
          defDiff: Math.round(defDiff * 10) / 10,
          balanceScore: Math.round(balanceScore)
        })
      }
    }, 50)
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
    setBalanceInfo(null)
  }

  // Export teams as text
  const exportTeams = () => {
    const getPlayerNames = (teamIds) => {
      return teamIds.map(id => {
        const player = matchedPlayers.find(p => p.id === id)
        return player?.name || 'Unknown'
      }).join('\n')
    }

    const text = `STRIKERS TEAM BALANCE
Generated: ${new Date().toLocaleString()}
Balance Score: ${balanceInfo?.balanceScore || 'N/A'}%

BLACK TEAM (PWR: ${balanceInfo?.teamATotal || 0})
${getPlayerNames(teamA) || 'No players'}

WHITE TEAM (PWR: ${balanceInfo?.teamBTotal || 0})
${getPlayerNames(teamB) || 'No players'}`

    navigator.clipboard.writeText(text).then(() => {
      alert('Teams copied to clipboard!')
    })
  }

  // Player card component matching premium aesthetic
  const PlayerCard = ({ playerId, source, showPower = true }) => {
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
        <span className="text-lg">{getCountryFlag(player.country)}</span>
        <span className="flex-1 text-white font-medium">{player.name}</span>

        {showPower && showStats && (
          <div className="flex items-center gap-2">
            {off !== null && def !== null && (
              <div className="flex items-center gap-1 text-xs">
                <span style={{ color: '#22c55e' }} title="Offensive Rating">
                  {off.toFixed(1)}
                </span>
                <span className="text-neutral-600">/</span>
                <span style={{ color: '#ef4444' }} title="Defensive Rating">
                  {def.toFixed(1)}
                </span>
              </div>
            )}
            <span
              className="text-sm font-bold px-2 py-0.5 rounded"
              style={{
                color: getPowerColor(player.power_rating),
                background: `${getPowerColor(player.power_rating)}20`
              }}
            >
              {player.power_rating}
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
  const TeamPanel = ({ title, teamIds, teamKey, color, total, avg, off, def }) => (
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
            <div className="text-sm font-bold" style={{ color: '#fbbf24' }}>
              PWR {total}
            </div>
            <div className="flex items-center justify-end gap-2 text-xs mt-1">
              <span style={{ color: '#22c55e' }} title="Total Offensive Rating">OFF {off}</span>
              <span className="text-neutral-600">/</span>
              <span style={{ color: '#ef4444' }} title="Total Defensive Rating">DEF {def}</span>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-1">
        {teamIds.map(id => (
          <PlayerCard key={id} playerId={id} source={teamKey} />
        ))}
        {teamIds.length === 0 && (
          <div className="text-center py-8 text-neutral-500 text-sm">
            Drag players here or use auto-balance
          </div>
        )}
      </div>
    </div>
  )

  if (!mounted) return null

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
                Intelligent fair team generation powered by PWR ratings
              </p>
            </div>
            <a
              href="/leaderboard"
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{
                background: 'rgba(255,255,255,0.05)',
                color: '#a3a3a3',
                border: '1px solid rgba(255,255,255,0.1)'
              }}
            >
              ← Leaderboard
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
                    <span className="text-sm text-neutral-300">Show PWR ratings</span>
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
                              <span style={{ color: entry.balanceScore >= 80 ? '#22c55e' : '#eab308' }}>
                                {entry.balanceScore}%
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

              {/* Balance Score */}
              {balanceInfo && (
                <div
                  className="rounded-xl p-4"
                  style={{
                    background: balanceInfo.balanceScore >= 80
                      ? 'linear-gradient(135deg, rgba(34,197,94,0.1) 0%, transparent 100%)'
                      : 'linear-gradient(135deg, rgba(234,179,8,0.1) 0%, transparent 100%)',
                    border: `1px solid ${balanceInfo.balanceScore >= 80 ? 'rgba(34,197,94,0.3)' : 'rgba(234,179,8,0.3)'}`
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-sm text-neutral-400">Balance Score</span>
                      <div
                        className="text-3xl font-bold"
                        style={{ color: balanceInfo.balanceScore >= 80 ? '#22c55e' : '#eab308' }}
                      >
                        {balanceInfo.balanceScore}%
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
                      <div>
                        <span className="text-neutral-500">PWR </span>
                        <span className="text-white font-medium">{balanceInfo.powerDiff}</span>
                      </div>
                      <div>
                        <span style={{ color: '#22c55e' }}>OFF </span>
                        <span className="text-white font-medium">{balanceInfo.offDiff}</span>
                      </div>
                      <div>
                        <span style={{ color: '#ef4444' }}>DEF </span>
                        <span className="text-white font-medium">{balanceInfo.defDiff}</span>
                      </div>
                    </div>
                    <div className="text-xs text-neutral-500">
                      difference between teams
                    </div>
                  </div>
                </div>
              )}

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
                        <PlayerCard playerId={id} source="unassigned" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Team Panels */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <TeamPanel
                  title="Black Team"
                  teamIds={teamA}
                  teamKey="teamA"
                  color="#525252"
                  total={balanceInfo?.teamATotal}
                  avg={balanceInfo?.teamAAvg}
                  off={balanceInfo?.teamAOff}
                  def={balanceInfo?.teamADef}
                />
                <TeamPanel
                  title="White Team"
                  teamIds={teamB}
                  teamKey="teamB"
                  color="#f5f5f5"
                  total={balanceInfo?.teamBTotal}
                  avg={balanceInfo?.teamBAvg}
                  off={balanceInfo?.teamBOff}
                  def={balanceInfo?.teamBDef}
                />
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
                    Paste player names in the input box on the left, then click "Match Players" to find them in the database.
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
