# Perk Protocol — Deep Code Analysis, Résumé & Vergleich mit Perculator (TITAN Starter Kit)

> **Analysedatum:** 29. März 2026  
> **Repository:** [kai-builds-ai/perk-protocol-public](https://github.com/kai-builds-ai/perk-protocol-public)  
> **Lokales Projekt:** `titan-starter-kit` v0.1.0 (dieses Repo)

---

## Inhaltsverzeichnis

1. [Executive Summary / Résumé](#1-executive-summary--résumé)
2. [Perk Protocol — Architektur-Analyse](#2-perk-protocol--architektur-analyse)
3. [On-Chain Programm (Rust/Anchor)](#3-on-chain-programm-rustanchor)
4. [TypeScript SDK](#4-typescript-sdk)
5. [Frontend (Next.js 14)](#5-frontend-nextjs-14)
6. [Oracle-System (PerkOracle)](#6-oracle-system-perkoracle)
7. [Formale Verifikation (Kani)](#7-formale-verifikation-kani)
8. [Sicherheitsanalyse](#8-sicherheitsanalyse)
9. [Bekannte Bugs & Incidents](#9-bekannte-bugs--incidents)
10. [Perculator (TITAN Starter Kit) — Analyse](#10-perculator-titan-starter-kit--analyse)
11. [Vergleich: Perk Protocol vs. Perculator](#11-vergleich-perk-protocol-vs-perculator)
12. [Stärken & Schwächen beider Projekte](#12-stärken--schwächen-beider-projekte)
13. [Fazit & Empfehlungen](#13-fazit--empfehlungen)

---

## 1. Executive Summary / Résumé

### Perk Protocol

**Perk Protocol** ist eine **permissionless Perpetual-Futures-Handelsplattform auf Solana**. Jeder kann einen gehebelten Derivatemarkt für beliebige SPL-Tokens erstellen — ohne Admin-Genehmigung. Market-Ersteller verdienen **10% aller Handelsgebühren für immer**.

| Eigenschaft | Detail |
|---|---|
| **Typ** | Perpetual Futures DEX (Solana) |
| **Pricing-Modell** | Virtual AMM (vAMM) — `x·y=k` Constant Product |
| **Risk Engine** | Vollständiger Port von Anatoly Yakovenkos **Percolator** |
| **Collateral** | USDC / USDT / PYUSD (Stablecoin-margined) |
| **Max Leverage** | 1–20x (pro Market konfigurierbar) |
| **Audit** | OtterSec verified ✅ (6 unabhängige Runden) |
| **Formale Verifikation** | 186 Kani-Proofs über 70 benannte Properties |
| **Fuzz Testing** | 5,9 Milliarden Instruktionssequenzen, null Findings |
| **Mainnet Program** | `3L72e4b8wKJ8ReMpLUeXxVNrRGpiK6m4VYxeSnecpNW2` |
| **Live** | [perk.fund](https://perk.fund) |
| **Lizenz** | Proprietary (All Rights Reserved) |
| **Sprachen** | TypeScript 59% / Rust 40.2% |

### Perculator (TITAN Starter Kit)

**TITAN Starter Kit** (`titan-starter-kit`) ist ein **leichtgewichtiges Client-Side SDK** für Web3-App-Retention. Es bietet Wallet-Verbindung (Demos Network), verifizierte Score-Submission und gamifizierte Challenge-Widgets.

| Eigenschaft | Detail |
|---|---|
| **Typ** | Client-Side SDK / UI-Komponenten-Bibliothek |
| **Fokus** | Retention, Gamification, Identity |
| **Wallet** | Demos Wallet (proprietäres Ökosystem) |
| **Verifizierung** | Client-Side Score-Signing + Server-Side Validation |
| **UI** | React Challenge-Widgets (Daily/Weekly) |
| **Lizenz** | MIT |
| **Version** | 0.1.0 (Early Stage) |

**Kernunterschied:** Perk ist ein vollständiges DeFi-Protokoll mit On-Chain-Logik, Risk Engine und Trading Terminal. Perculator/TITAN ist ein Client-Side Toolkit für Gamification und Wallet-Integration — kein Handelsprotokoll.

---

## 2. Perk Protocol — Architektur-Analyse

### Systemkomponenten

```
┌─────────────────────────────────────────────────────────────────┐
│                        PERK PROTOCOL                            │
├─────────────┬──────────────┬──────────────┬────────────────────┤
│  Frontend   │  TypeScript   │   Cranker    │   On-Chain         │
│  (Next.js)  │  SDK          │   Bots (4)   │   Program (Rust)   │
├─────────────┼──────────────┼──────────────┼────────────────────┤
│ Market      │ PerkClient   │ Funding      │ 20 Instructions    │
│ Explorer    │ Instructions │ Liquidation  │ Percolator Engine  │
│ Trade View  │ Math Utils   │ Trigger Exec │ vAMM Execution     │
│ Launch Page │ PDA Helpers  │ AMM Peg      │ Account State      │
│ Admin Panel │ Cranker Logic│ Oracle Update│ PerkOracle         │
└─────────────┴──────────────┴──────────────┴────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    │   Solana Mainnet   │
                    │   USDC/USDT/PYUSD  │
                    │   Jupiter + Birdeye│
                    └───────────────────┘
```

### Datenfluss — Trade Execution

```
User klickt "Long 5x SOL"
  → Frontend baut TX (pre-built während User tippt)
  → openPosition(side=Long, size, leverage=5, maxSlippage)
  → On-Chain:
      1. Settle User (Funding, lazy Liquidation-Check)
      2. Validate Leverage & Margin
      3. Execute gegen vAMM (base × quote = k)
      4. Slippage-Check vs. Oracle-Preis
      5. Fee: notional × fee_bps → 10% Creator / 90% Protocol
      6. Update Position, Market OI, A/K Snapshots
  → Optimistic UI zeigt sofort "Position offen"
  → Confirmation nach ~400ms (Solana Slot)
```

### Account-Strukturen (PDAs)

| Account | Seeds | Zweck |
|---|---|---|
| **Protocol** | Singleton | Globale Config, Pause, Fee-Split, Stats |
| **Market** | `[b"market", token_mint, creator]` | vAMM State, OI, Risk Engine, Fees |
| **UserPosition** | `[b"position", market, user]` | Collateral, Position, Funding Index |
| **TriggerOrder** | `[b"trigger", market, user, order_id]` | Limit/Stop/TP Orders (max 8/User) |
| **PerkOracle** | `[b"perk_oracle", token_mint]` | Preis, EMA, Confidence, Staleness |

---

## 3. On-Chain Programm (Rust/Anchor)

### Struktur

```
programs/perk-protocol/src/
├── lib.rs              # Anchor #[program] Entry Point
├── constants.rs        # Seeds, Bounds, Defaults
├── errors.rs           # Custom Error Codes
├── engine/             # Percolator Risk Engine (vollständiger Port)
│   ├── mod.rs
│   ├── wide_math.rs    # U256/I256 Arithmetik
│   ├── i128_types.rs   # Signed Fixed-Point
│   ├── risk.rs         # H/A/K Socialization
│   ├── funding.rs      # Funding Rate Berechnung
│   ├── margin.rs       # Equity, IM/MM Thresholds
│   └── settlement.rs   # Lazy Account Settlement
├── instructions/       # 20 Instruction Handler
│   ├── initialize.rs
│   ├── create_market.rs
│   ├── deposit.rs / withdraw.rs
│   ├── open_position.rs / close_position.rs
│   ├── liquidate.rs
│   ├── crank_funding.rs
│   ├── place_trigger_order.rs / execute_trigger_order.rs
│   ├── cancel_trigger_order.rs
│   ├── update_amm_peg.rs
│   ├── admin_*.rs      # Pause, Config, Oracle
│   └── ...
└── state/              # Account Definitionen
    ├── market.rs
    ├── user_position.rs
    ├── protocol.rs
    ├── trigger_order.rs
    └── oracle.rs
```

### Percolator Risk Engine — Kernmechanismen

#### H — Haircut Ratio
Wenn der Vault unter Stress steht (Verbindlichkeiten > Assets), werden profitable Exits proportional reduziert. **Eingezahltes Kapital wird nie gekürzt** — nur Gewinne. Selbstheilend.

#### A/K — Overhang Clearing
- **A sinkt** → Bankrotte Liquidationen verkleinern alle Positionen auf dieser Seite gleichmäßig
- **K verschiebt sich** → Defizite werden als gleicher Pro-Einheit-Verlust absorbiert
- **O(1) pro Account** — kein ADL-Queue, keine Sortierung

#### Drei-Phasen-Recovery (vollständig autonom)
```
Normal → DrainOnly → ResetPending → Normal
         (A < Threshold,   (OI = 0,        (Side reopens)
          kein neues OI)    Snapshot K,
                            Reset A,
                            Epoch++)
```
Kein Admin-Eingriff. Keine Governance-Abstimmung.

#### Warmup Window (Anti-Oracle-Manipulation)
Neuer Profit geht in `reserved_pnl` (gesperrt), konvertiert linear über ~400 Sekunden (~1000 Slots) zu matured Profit. Verhindert Pump-Oracle-Claim-Dump-Angriffe.

### Kritische Code-Patterns

**Positiv:**
- Checked Arithmetic überall (`checked_add`, `checked_mul`, `checked_div`)
- Deterministische PDA-Derivation (keine Race Conditions)
- Immutable Market-Parameter nach Erstellung (kein Rug-Pull möglich)
- Fail-closed Design (lieber halt als falsch handeln)

**Risiken:**
- Komplexität der Percolator-Engine (schwer zu auditen)
- vAMM-Slippage bei niedrigem k (Memecoin-Markets)
- Funding Rate Cap ±0.1% könnte bei extremer Volatilität zu langsam konvergieren

---

## 4. TypeScript SDK

### Struktur

```
sdk/src/
├── index.ts           # Barrel Exports
├── client.ts          # PerkClient — Hauptinterface
├── constants.ts       # Adressen, Seeds, Config
├── cranker.ts         # Cranker-Logik (Funding, Liquidation)
├── oracle-cranker.ts  # Oracle-Updates (Jupiter + Birdeye)
├── pda.ts             # PDA-Derivation Helpers
├── types.ts           # TypeScript Type Definitions
├── math.ts            # Fixed-Point Arithmetik (BN.js)
└── idl.json           # Anchor IDL
```

### SDK-Qualitätsmerkmale

| Aspekt | Bewertung |
|---|---|
| **Type Safety** | Vollständig typisiert (TypeScript) |
| **Math Safety** | BN.js für alle Berechnungen (kein floating point) |
| **Error Handling** | Custom Error Codes vom On-Chain Programm |
| **PDA Derivation** | Deterministische Seed-Berechnung |
| **Cranker Support** | Eingebaut — Funding, Liquidation, Oracle, Trigger |
| **Testing** | E2E Devnet Integration Tests |

---

## 5. Frontend (Next.js 14)

### Design-Philosophie

> *"Bloomberg Terminal × Hyperliquid"*

| Entscheidung | Begründung |
|---|---|
| **Kein Landing Page** | App = Produkt ab Pixel 1 |
| **Desktop-First** | Min 1280px, Mobile = anderes Produkt |
| **Keine Animationen** | Information > Ästhetik |
| **Strenge Farbsemantik** | Grün/Rot NUR für Profit/Loss |
| **2 Fonts** | JetBrains Mono (Zahlen) + Space Grotesk (UI) |
| **WebSocket-Only** | Sub-100ms Price Updates |
| **Optimistic UI** | <50ms Trade Submission |

### Performance-Budgets

| Metrik | Ziel |
|---|---|
| First Contentful Paint | < 800ms |
| Time to Interactive | < 1.5s |
| Price Update Latency | < 100ms |
| Trade Submission | < 50ms (perceived) |
| Main JS Bundle | < 150KB gzipped |

### Anti-AI-Slop Regeln (bemerkenswert)

Explizit verboten:
- Inter, Roboto, Geist Fonts
- Gradients, Shadows, Glassmorphism
- Purple/Teal als Akzentfarben
- `border-radius > 4px` auf Nicht-Buttons
- Particle Effects, Entrance Animations

---

## 6. Oracle-System (PerkOracle)

### Architektur

```
Jupiter Price API ──┐
                    ├──▶ Off-Chain Cranker ──▶ update_perk_oracle IX ──▶ PerkOraclePrice PDA
Birdeye API ────────┘         │
                              ├── 5% Divergenz-Check (fail-closed)
                              ├── Preis-Mittelung
                              └── ~10s Update-Zyklus
```

### 6 On-Chain Sicherheitschecks (jedes Update)

| Check | Regel |
|---|---|
| Authority | `signer == oracle.authority` |
| Not Frozen | `!oracle.is_frozen` |
| Staleness Gap | `now - last_update < max_staleness × 2` |
| Min Sources | `num_sources >= min_sources` |
| Price Positive | `price > 0` |
| Rate Limit | `slot > last_slot` (max 1/Slot) |

### Price Banding (pro Oracle konfigurierbar)

| Market-Typ | Band | Begründung |
|---|---|---|
| Memecoins | 0 (deaktiviert) | Wilde Preisbewegungen sind das Produkt |
| Majors (SOL, BTC) | 500 bps (5%/Update) | Begrenzt kompromittierten Cranker |
| Stablecoins | 100 bps (1%/Update) | Halt bei Depeg |

### Fail-Closed Invarianten

1. Kein Trade auf stale Price → Revert
2. Kein Trade auf frozen Oracle → sofortiger Halt
3. Keine Single-Entity kann Preis bewegen → min 2 Sources
4. Cranker-Kompromiss kann keine Funds stehlen → nur Preis-Schreibrechte
5. Oracle-Failure = Halt, nie "use bad price"

---

## 7. Formale Verifikation (Kani)

### Übersicht

**186 Kani-Proofs** über **70 benannte Properties** in 7 Kategorien:

| Kategorie | Fokus | Properties |
|---|---|---|
| 1 — Arithmetik | Wide Math, Rounding, Identities | 15 |
| 2 — Safety/Conservation | Conservation Laws, No-Mint, Bounds | 20 |
| 3 — Invarianten | Aggregates, State Machine | 10 |
| 4 — Liveness | Progress-Garantien | 5 |
| 5 — Funding | Pre-Scaled Rate Correctness | 7 |
| 6 — Margin & Liquidation | Equity, Thresholds, Deficit | 8 |
| 7 — Red-Team Gaps | Neu entdeckte Engine-Proofs | 5 |

### Kritischste Property

**P2.7 — Funding Cannot Mint Tokens** (als *critical* markiert, war in R1 vacuous):
> Funding-Zahlungen dürfen niemals neue Tokens erzeugen. Die Summe aller Funding-Transfers muss null sein.

### Zusätzliche Sicherheitsmaßnahmen

- **5,9 Milliarden** randomisierte Instruktionssequenzen (Fuzz Testing) — null Findings
- **6 unabhängige Audit-Runden** durch OtterSec
- **117 Kani-Proofs** (README-Zahl) / **186 Proofs** (PROOF-SPEC-Zahl, inkl. Red-Team-Erweiterungen)

---

## 8. Sicherheitsanalyse

### Admin-Audit Ergebnisse (26. März 2026)

| Severity | Count |
|---|---|
| Critical / High | **0** |
| Medium | **3** |
| Low | **5** |
| Informational | **5** |

### Medium-Severity Findings

| ID | Problem | Impact |
|---|---|---|
| **M-1** | `unsafe-eval` in CSP | XSS-Vektor bei Dependency-Kompromiss |
| **M-2** | `submittingRef` Deadlock in WithdrawSol | Widget permanent gesperrt bis Page Reload |
| **M-3** | SOL Amount Parsing — Scientific Notation | Uncaught BN.js Exception |

### Operationelle Risiken (HÖCHSTE PRIORITÄT)

| Parameter | Aktueller Wert | Risiko |
|---|---|---|
| `maxPriceChangeBps` | **0 (deaktiviert)** | ⚠️ Kein Circuit Breaker — ein schlechtes Oracle-Update kann Massen-Liquidationen auslösen |
| `circuitBreakerDeviationBps` | **0 (deaktiviert)** | ⚠️ Gleiche Sorge |
| `maxStalenessSeconds` | **120s** | ⚠️ Zu großzügig für Perps — 2-Minuten-alte Preise ermöglichen Oracle-Exploitation |

### Key Management (vorbildlich)

- **5 separate Wallets** (Admin, Oracle Authority, Liquidation Cranker, Fee Collection, Funding)
- Admin-Key nur auf Hardware Wallet (Ledger)
- Oracle Authority kann nur Preise schreiben — kein Vault-Zugriff
- Monatliche Key-Rotation für Oracle Authority

---

## 9. Bekannte Bugs & Incidents

### K-Coefficient Bug (29. März 2026 — HEUTE)

**Schweregrad:** Kritisch (Phantom-PnL, reale Verluste)

**Root Cause:** `create_market.rs` initialisierte `last_market_slot`, `current_slot` und `last_oracle_price` nicht → Default 0 → erster User-Interaction berechnete ~409 Millionen Slots Gap → katastrophale K-Coefficient-Werte.

**Impact:**
- $35 Short bei 3x → $22 Phantom-Verlust (62% in Minuten auf flachem Chart)
- $5 Short bei 3x → +$4.95 Phantom-Gewinn (+49.80%) ohne Preisbewegung
- Alle 6 Markets betroffen (TRUMP-PERP, SOL, MOODENG, NEET, TROLL, Buttcoin)

**Fix (3 Teile):**
1. Initialisierung in `create_market.rs` (Root Cause)
2. Admin-Reset-Instruction für korrupte Markets
3. Gap Guard: `total_dt` Cap bei 1.000.000 Slots

**Lehre:** Selbst mit 186 formalen Proofs und 5,9 Milliarden Fuzz-Sequenzen wurde ein trivialer Initialisierungsfehler übersehen. Die Proofs testeten die Engine-Logik, nicht die Instruction-Handler-Initialisierung.

---

## 10. Perculator (TITAN Starter Kit) — Analyse

### Architektur

```
titan-starter-kit/
├── index.js                    # Barrel Exports
├── demos-connect.js            # Demos Wallet Connection
├── verified-scores.js          # Score Signing & Validation
├── package.json                # MIT, v0.1.0
└── examples/
    ├── basic-connect.html      # Standalone HTML Demo
    └── challenge-widget.jsx    # React Challenge Components
```

### Modul-Analyse

#### `demos-connect.js` — Wallet-Verbindung

**Funktionen:**
- `connectDemos()` — Entdeckt und verbindet Demos Wallet Extension
- `getDemosIdentities()` — Holt verknüpfte Identitäten (Wallets + Web2)
- `signMessage()` — Signiert Nachrichten mit Demos Wallet

**Code-Qualität:**

| Aspekt | Bewertung | Details |
|---|---|---|
| Error Handling | ✅ Gut | Alle Pfade haben Error-Throws |
| Retry Logic | ✅ Gut | Konfigurierbare Retries + Delay |
| Provider Discovery | ✅ Robust | Event-basiert + Global Fallbacks + Retry |
| Browser Check | ✅ | `typeof window === 'undefined'` Guard |
| Type Safety | ⚠️ Fehlt | Kein TypeScript, keine JSDoc-Types für Returns |
| Race Conditions | ⚠️ Möglich | `found` Flag ohne Mutex (JS single-threaded, aber Promise-Timing) |

**Discovery-Mechanismus (bemerkenswert):**
```
1. Event Listener: 'demosAnnounceProvider'
2. Global Fallbacks: window.demos?.provider || window.demosProvider || window.demos
3. Request Event: 'demosRequestProvider'
4. Retry Loop: bis maxRetries (default 5, 600ms delay)
```

#### `verified-scores.js` — Score-Verifizierung

**Funktionen:**
- `buildScorePayload()` — Deterministisches Score-Payload
- `submitScore()` — POST an Verification Endpoint
- `validatePayload()` — Server-Side Validation Helper

**Code-Qualität:**

| Aspekt | Bewertung | Details |
|---|---|---|
| Determinismus | ✅ | `Math.floor()` für Score und Timestamp |
| Timestamp | ✅ | Unix Seconds, 300s Freshness Window |
| Bounds Check | ✅ | Score 0–1.000.000, Time 0–7.200s |
| Mode Validation | ⚠️ Eingeschränkt | Nur 'dodge' und 'shooter' hardcoded |
| Difficulty Validation | ⚠️ Eingeschränkt | Nur 'easy', 'medium', 'hard' |
| Replay Protection | ⚠️ Schwach | Nur Timestamp-basiert, kein Nonce |
| Signature Verification | ❌ Fehlt | `validatePayload()` prüft NICHT die Signatur |

**Sicherheitslücke:**
```javascript
// validatePayload() prüft nur Felder, NICHT die Signatur!
// Ein Angreifer kann beliebige Scores mit gültigen Feldern submitten
// Kommentar sagt "Signature verification should be done with Demos SDK or nacl"
// → Aber es gibt keine Implementierung dafür
```

#### `challenge-widget.jsx` — React UI

**Komponenten:**
- `ChallengeWidget` — Container mit Daily + Weekly + Streak
- `DailyChallenge` / `WeeklyChallenge` — Einzelne Challenge-Karten
- `ChallengeCard` — Interne Karte mit Progress Bar

**Code-Qualität:**

| Aspekt | Bewertung | Details |
|---|---|---|
| Komponentenstruktur | ✅ Sauber | Klare Trennung, Props-basiert |
| Styling | ⚠️ Inline | Kein CSS-in-JS oder Tailwind |
| Responsiveness | ❌ Fehlt | Keine Media Queries |
| Accessibility | ❌ Fehlt | Keine ARIA Labels, keine Keyboard Nav |
| State Management | ❌ Fehlt | Rein presentational, kein State |
| Persistence | ❌ Fehlt | Kein localStorage/API für Challenge-Progress |

#### `basic-connect.html` — Demo

- Standalone HTML mit inline JavaScript
- Dupliziert `discoverProvider()` Logik (DRY-Verletzung)
- TITAN-Branding ("TITAN × Demos Connect")
- Cyberpunk-Ästhetik (#02040a Background, #00F0FF Accent)

---

## 11. Vergleich: Perk Protocol vs. Perculator (TITAN Starter Kit)

### Grundlegender Vergleich

| Dimension | Perk Protocol | Perculator (TITAN) |
|---|---|---|
| **Projekttyp** | DeFi-Protokoll (Perpetual Futures DEX) | Client-Side SDK (Retention/Gamification) |
| **Komplexität** | Extrem hoch (~295 Commits, Tausende LOC) | Niedrig (~300 LOC total) |
| **On-Chain Logik** | 20 Anchor Instructions, Risk Engine | Keine (nur Client-Side) |
| **Sprachen** | Rust 40% + TypeScript 59% | JavaScript 100% |
| **Type Safety** | Vollständig (Rust + TypeScript) | Keine (Plain JS, keine Types) |
| **Testing** | 186 Kani Proofs + 5.9B Fuzz + E2E | Keine Tests |
| **Audit** | OtterSec (6 Runden) | Kein Audit |
| **Lizenz** | Proprietary | MIT |
| **Reife** | Production (Mainnet deployed) | Pre-Alpha (v0.1.0) |
| **Team-Größe** | Mindestens 1 erfahrener Entwickler (Kai) | Unklar |

### Technischer Vergleich

| Aspekt | Perk Protocol | Perculator (TITAN) |
|---|---|---|
| **Wallet Integration** | Standard Solana Wallet Adapter | Custom Demos Wallet Discovery |
| **Identität** | On-Chain (Solana Keypair) | Demos Network (Web2 + Web3) |
| **Verifizierung** | On-Chain (Anchor Program) | Client-Side Signing + Server Validation |
| **Pricing** | vAMM + Oracle (Jupiter/Birdeye) | N/A |
| **Risk Management** | Percolator Engine (H/A/K) | N/A |
| **UI Framework** | Next.js 14 + Tailwind | React (Peer Dependency) |
| **Real-Time Data** | WebSocket (Pyth + Solana) | Keine |
| **Error Handling** | Comprehensive (On-Chain + SDK) | Basic (try/catch) |
| **Documentation** | Umfangreich (8+ Markdown-Docs) | JSDoc-Kommentare |

### Architektur-Vergleich

```
PERK PROTOCOL                          PERCULATOR (TITAN)
═══════════════                        ══════════════════

┌──────────────────┐                   ┌──────────────────┐
│   Next.js 14     │                   │   (Consumer App)  │
│   Trading UI     │                   │   imports TITAN   │
├──────────────────┤                   ├──────────────────┤
│   TypeScript SDK │                   │   demos-connect   │
│   PerkClient     │                   │   verified-scores │
│   Math / PDA     │                   │   challenge-widget│
├──────────────────┤                   ├──────────────────┤
│   Cranker Bots   │                   │   (kein Backend)  │
│   4 async loops  │                   │                   │
├──────────────────┤                   ├──────────────────┤
│   Anchor Program │                   │   Demos Extension │
│   20 Instructions│                   │   (3rd Party)     │
│   Percolator     │                   │                   │
├──────────────────┤                   └──────────────────┘
│   Solana Mainnet │
│   USDC/USDT/PYUSD│
└──────────────────┘

Schichten: 5                           Schichten: 2-3
LOC: ~10.000+                          LOC: ~300
```

### Sicherheitsvergleich

| Sicherheitsaspekt | Perk Protocol | Perculator (TITAN) |
|---|---|---|
| **Formale Verifikation** | ✅ 186 Kani Proofs | ❌ Keine |
| **Fuzz Testing** | ✅ 5.9B Sequenzen | ❌ Keine |
| **Audit** | ✅ OtterSec (6 Runden) | ❌ Kein Audit |
| **Replay Protection** | ✅ On-Chain Nonce | ⚠️ Nur Timestamp (300s) |
| **Signature Verification** | ✅ On-Chain (Ed25519) | ❌ Nicht implementiert |
| **Input Validation** | ✅ On-Chain + SDK | ⚠️ Nur `validatePayload()` |
| **Key Management** | ✅ 5 separate Wallets | N/A |
| **Circuit Breakers** | ⚠️ Aktuell deaktiviert | N/A |
| **Rate Limiting** | ✅ 1 Oracle Update/Slot | ❌ Keine |

### Gemeinsamkeiten

Trotz der fundamentalen Unterschiede gibt es Berührungspunkte:

1. **Solana-Ökosystem** — Beide operieren im Solana-Umfeld
2. **Wallet-Integration** — Beide verbinden Wallets (unterschiedliche Ansätze)
3. **Signatur-basierte Verifizierung** — Beide nutzen kryptographische Signaturen
4. **JavaScript/TypeScript** — Beide haben JS/TS-Komponenten
5. **Permissionless Design** — Perk: jeder erstellt Markets; TITAN: jeder integriert das SDK

---

## 12. Stärken & Schwächen beider Projekte

### Perk Protocol

**Stärken:**
- ✅ Produktionsreifes DeFi-Protokoll auf Mainnet
- ✅ Formale Verifikation (186 Proofs) — extrem selten in DeFi
- ✅ Percolator Risk Engine — bewährtes Modell von Anatoly Yakovenko
- ✅ Permissionless Market Creation — pump.fun-Modell für Perps
- ✅ Umfangreiche Dokumentation (8+ Docs)
- ✅ Professionelles Design-System (Anti-AI-Slop)
- ✅ Fail-Closed Oracle Design
- ✅ 10% Creator Fee — starker Anreiz für Market-Erstellung

**Schwächen:**
- ❌ K-Coefficient Bug (kritisch, heute entdeckt) — trotz 186 Proofs
- ❌ Circuit Breakers deaktiviert (operationelles Risiko)
- ❌ `maxStalenessSeconds` zu hoch (120s)
- ❌ Proprietäre Lizenz — kein Community-Fork möglich
- ❌ Desktop-Only — schließt Mobile-First-User aus
- ❌ Komplexität der Percolator-Engine (schwer zu auditen)
- ❌ `unsafe-eval` in CSP
- ❌ Deadlock-Bug in Admin WithdrawSol

### Perculator (TITAN Starter Kit)

**Stärken:**
- ✅ MIT-Lizenz — frei nutzbar
- ✅ Einfache API — schnelle Integration
- ✅ Robuste Provider Discovery (Event + Fallback + Retry)
- ✅ Saubere Komponentenstruktur (Challenge Widget)
- ✅ Deterministisches Score-Payload
- ✅ Gute JSDoc-Dokumentation

**Schwächen:**
- ❌ Keine Signatur-Verifizierung implementiert (kritische Lücke)
- ❌ Kein TypeScript (keine Type Safety)
- ❌ Keine Tests (keine Unit, Integration oder E2E)
- ❌ Keine Accessibility (ARIA, Keyboard)
- ❌ Keine Responsiveness
- ❌ Replay-Schutz nur über Timestamp (schwach)
- ❌ DRY-Verletzung (Discovery-Logik dupliziert in HTML-Demo)
- ❌ Kein State Management in Widgets
- ❌ Kein Persistence Layer
- ❌ Abhängigkeit von proprietärem Demos Wallet
- ❌ v0.1.0 — sehr frühe Phase

---

## 13. Fazit & Empfehlungen

### Perk Protocol

Perk Protocol ist ein **beeindruckend ambitioniertes Projekt** — ein vollständiges Perpetual-Futures-DEX mit formaler Verifikation, das auf Solana Mainnet deployed ist. Die Architektur ist durchdacht, die Dokumentation vorbildlich, und die Sicherheitsmaßnahmen (186 Kani-Proofs, OtterSec-Audit) setzen einen hohen Standard.

**Aber:** Der K-Coefficient Bug zeigt, dass selbst umfangreiche formale Verifikation blinde Flecken haben kann — die Proofs testeten die Engine-Mathematik, nicht die Instruction-Handler-Initialisierung. Die deaktivierten Circuit Breakers sind ein ernstes operationelles Risiko.

**Empfehlungen für Perk:**
1. 🔴 Circuit Breakers sofort aktivieren
2. 🔴 `maxStalenessSeconds` auf 30–60s reduzieren
3. 🔴 K-Coefficient Fix deployen und alle Markets resetten
4. 🟡 Kani-Proofs auf Instruction-Handler-Ebene erweitern
5. 🟡 `unsafe-eval` aus CSP entfernen
6. 🟡 Mobile-Strategie entwickeln

### Perculator (TITAN Starter Kit)

TITAN ist ein **frühes Konzept** mit gutem Grundansatz, aber erheblichen Lücken in Sicherheit und Qualität. Es ist kein Konkurrent zu Perk Protocol — die Projekte operieren in völlig verschiedenen Domänen.

**Empfehlungen für TITAN:**
1. 🔴 Signatur-Verifizierung implementieren (kritische Sicherheitslücke)
2. 🔴 TypeScript-Migration (Type Safety)
3. 🔴 Replay-Schutz mit Nonce statt nur Timestamp
4. 🟡 Test-Suite aufbauen (Jest/Vitest)
5. 🟡 Accessibility für Challenge Widgets
6. 🟡 State Management + Persistence Layer
7. 🟢 DRY: Discovery-Logik nicht duplizieren
8. 🟢 CSS-Framework (Tailwind) statt Inline Styles

### Gesamtbewertung

| Kriterium | Perk Protocol | Perculator (TITAN) |
|---|---|---|
| **Code-Qualität** | ⭐⭐⭐⭐ | ⭐⭐ |
| **Sicherheit** | ⭐⭐⭐⭐ | ⭐ |
| **Dokumentation** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| **Testing** | ⭐⭐⭐⭐⭐ | ⭐ |
| **Architektur** | ⭐⭐⭐⭐⭐ | ⭐⭐ |
| **Reife** | ⭐⭐⭐⭐ | ⭐ |
| **Innovation** | ⭐⭐⭐⭐⭐ | ⭐⭐ |
| **Gesamt** | **4.4 / 5** | **1.7 / 5** |

---

*Analyse erstellt am 29. März 2026. Basierend auf öffentlich zugänglichem Code und Dokumentation.*
