/**
 * Challenge Widget — drop-in React component for daily/weekly challenges
 *
 * Usage:
 *   <ChallengeWidget
 *     daily={{ key: 'survive30', type: 'survive', target: 30, label: 'Survive 30s' }}
 *     weekly={{ key: 'score3000', type: 'score', target: 3000, label: 'Score 3,000' }}
 *     currentScore={score}
 *     currentTime={runTime}
 *     streak={3}
 *   />
 */
import React from 'react'

export function ChallengeWidget({ daily, weekly, currentScore = 0, currentTime = 0, streak = 0 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: 'Rajdhani, sans-serif' }}>
      <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: '#666' }}>
        Streak: <span style={{ color: '#00F0FF' }}>{streak}</span>
      </div>
      {daily && <ChallengeCard title="DAILY" challenge={daily} value={daily.type === 'survive' ? currentTime : currentScore} />}
      {weekly && <ChallengeCard title="WEEKLY" challenge={weekly} value={weekly.type === 'survive' ? currentTime : currentScore} />}
    </div>
  )
}

export function DailyChallenge({ challenge, value }) {
  return <ChallengeCard title="DAILY CHALLENGE" challenge={challenge} value={value} />
}

export function WeeklyChallenge({ challenge, value }) {
  return <ChallengeCard title="WEEKLY CHALLENGE" challenge={challenge} value={value} />
}

function ChallengeCard({ title, challenge, value = 0 }) {
  const percent = Math.min(100, (value / challenge.target) * 100)
  const complete = value >= challenge.target

  return (
    <div style={{
      background: 'rgba(255,255,255,0.05)',
      border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: 16,
      padding: 20
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <span style={{ fontSize: 11, letterSpacing: 3, color: '#999', fontWeight: 700 }}>{title}</span>
        <span style={{ fontSize: 10, letterSpacing: 3, color: complete ? '#00ff88' : '#555', fontWeight: 700 }}>
          {complete ? 'COMPLETE' : 'IN PROGRESS'}
        </span>
      </div>
      <div style={{ fontSize: 18, fontWeight: 900, color: '#fff', marginBottom: 8 }}>{challenge.label}</div>
      <div style={{ fontSize: 13, color: '#888', marginBottom: 16 }}>
        {Math.floor(value)} / {challenge.target}
      </div>
      <div style={{ height: 6, background: 'rgba(255,255,255,0.1)', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${percent}%`, background: '#00F0FF', transition: 'width 0.3s' }} />
      </div>
    </div>
  )
}
