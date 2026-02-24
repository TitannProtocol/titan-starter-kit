/**
 * Verified Scores — sign game runs client-side, validate server-side
 *
 * Usage:
 *   import { signMessage } from './demos-connect.js'
 *   const payload = buildScorePayload({ score: 1200, mode: 'dodge', difficulty: 'hard', time: 45.2 })
 *   const signature = await signMessage(provider, JSON.stringify(payload))
 *   const result = await submitScore({ payload, signature, address }, 'https://titan-protocol.xyz/api/verify-score')
 */

/**
 * Build a deterministic score payload for signing.
 * @param {{ score: number, mode: string, difficulty: string, time: number }} run
 * @returns {object}
 */
export function buildScorePayload({ score, mode, difficulty, time }) {
  return {
    protocol: 'titan-v1',
    score: Math.floor(score),
    mode,
    difficulty,
    time: Math.floor(time * 100) / 100,
    ts: Math.floor(Date.now() / 1000)
  }
}

/**
 * Submit a signed score to the verification endpoint.
 * @param {{ payload: object, signature: string, address: string }} data
 * @param {string} endpoint — e.g. '/api/verify-score'
 * @returns {Promise<{ verified: boolean, id?: string, error?: string }>}
 */
export async function submitScore({ payload, signature, address }, endpoint = '/api/verify-score') {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload, signature, address })
  })
  return res.json()
}

/**
 * Verify a score payload (server-side helper).
 * Checks: timestamp freshness, score bounds, required fields.
 * Signature verification should be done with Demos SDK or nacl.
 * @param {object} payload
 * @returns {{ valid: boolean, reason?: string }}
 */
export function validatePayload(payload) {
  if (!payload || payload.protocol !== 'titan-v1') return { valid: false, reason: 'invalid_protocol' }
  if (typeof payload.score !== 'number' || payload.score < 0 || payload.score > 1000000) return { valid: false, reason: 'invalid_score' }
  if (!['dodge', 'shooter'].includes(payload.mode)) return { valid: false, reason: 'invalid_mode' }
  if (!['easy', 'medium', 'hard'].includes(payload.difficulty)) return { valid: false, reason: 'invalid_difficulty' }
  if (typeof payload.time !== 'number' || payload.time < 0 || payload.time > 7200) return { valid: false, reason: 'invalid_time' }

  const now = Math.floor(Date.now() / 1000)
  if (Math.abs(now - payload.ts) > 300) return { valid: false, reason: 'expired' }

  return { valid: true }
}
