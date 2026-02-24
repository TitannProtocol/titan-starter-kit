/**
 * TITAN Starter Kit
 * Drop-in retention + identity components for Web3 apps
 *
 * Quick start:
 *   import { connectDemos, verifyScore, DailyChallenge } from 'titan-starter-kit'
 */

export { connectDemos, getDemosIdentities, signMessage } from './demos-connect.js'
export { verifyScore, submitScore } from './verified-scores.js'
export { DailyChallenge, WeeklyChallenge, ChallengeWidget } from './examples/challenge-widget.jsx'
