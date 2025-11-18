# Friends Betting Pool - Private Match Predictions

## Overview
A private, friends-only betting web application for a single match with virtual balances. This is a non-commercial pool-based (pari-mutuel) betting system where the house never pays from its own pocket.

## Purpose
Enable friends to place virtual bets on a single match across multiple markets (Match Result, Goal Range, Fight Yes/No, Total Cards) with automatic odds calculation and payout distribution.

## Current State (November 18, 2025)
- **Phase**: Development in progress
- **Completed**: 
  - Frontend architecture with all pages and components
  - TypeScript schemas for all data models
  - Authentication system with session management
  - Material Design implementation with Inter/Roboto Mono fonts
- **In Progress**: Backend API implementation
- **Next**: Integration and testing

## Project Architecture

### Frontend (React + TypeScript)
- **Main Page**: Guest and authenticated user view with live odds, match info, betting interface
- **Auth Page**: Login/Register with tabs
- **Admin Page**: Match config, virtual seeds, user management, bets overview, settlement
- **Components**: 
  - MatchCard: Displays match details with status badges
  - MarketCard: Shows outcomes with live odds (auto-refresh every 10s)
  - BetDialog: Bet placement with disclaimer and potential payout calculation
  - DepositDialog: Virtual balance deposit with friend disclaimer

### Backend (Node.js + Express + TypeScript)
- **In-Memory Storage**: Users, sessions, match, markets, outcomes, bets, deposit requests
- **Betting Engine**: Pure functions for odds calculation and settlement
- **Authentication**: Session-based with Bearer tokens
- **API Routes**:
  - Public: GET /api/match, GET /api/markets/:id/odds
  - Auth: POST /api/register, POST /api/login
  - Protected: POST /api/deposit, POST /api/bets, GET /api/my-bets
  - Admin: All config, user management, and settlement endpoints

### Key Features
1. **Guest Mode**: Unauthenticated users can view match and odds
2. **Pool-based Odds**: Uses virtual seeds + real stakes for display odds, only real stakes for final odds
3. **4 Market Types**:
   - MATCH_RESULT: HOME/DRAW/AWAY based on final score
   - GOAL_RANGE: Total goals in ranges (0-2, 3-4, 5-6, 7+)
   - FIGHT: YES/NO for fight occurrence
   - CARD_RANGE: Total cards in ranges (0, 1, 2, 3+)
4. **Automatic Locking**: Markets lock 30 min before match start
5. **Settlement**: Admin enters final results, system calculates winners and distributes payouts

## Data Models

### User
- id, username, passwordHash (TODO: implement bcrypt), isAdmin, balance

### Match
- id, homeTeam, awayTeam, startTime, lockTime
- Optional settlement data: homeGoals, awayGoals, fightOccurred, totalCards

### Market & Outcome
- Market: id, matchId, type, label, lockTime, outcomes[]
- Outcome: id, marketId, label, virtualSeed, optional metadata (code, goals/cards ranges)

### Bet
- id, userId, matchId, marketId, outcomeId, amount, oddsAtPlacement, createdAt

### Session
- token, userId (in-memory, TODO: add expiration)

## Pool System (Pari-Mutuel)

### Before Lock (Display Odds)
- `displayStake_j = R_j + V_j` (real bets + virtual seed)
- `displayOdds_j = displayTotal / displayStake_j`

### After Lock (Final Odds)
- Ignore virtual seeds
- `finalOdds_j = realTotal / R_j` (only real stakes)

### Settlement
- Determine winning outcome per market type rules
- Calculate payouts: `payout = (bet.amount / winnerTotal) * realTotal`
- Add payouts to user balances

## Design System
- **Fonts**: Inter (UI), Roboto Mono (numbers/odds)
- **Colors**: Material Design with green primary (#4CAF50 area), neutral grays
- **Layout**: Responsive with max-w-7xl container, cards for all sections
- **Spacing**: Consistent 4-6 gap, 8 card padding
- **Components**: Shadcn UI with custom styling

## User Preferences
- Material Design approach for data-dense betting interface
- Clear information hierarchy with odds prominently displayed
- Mobile-first responsive design
- Live odds updates every 10 seconds when markets are open

## Recent Changes
- November 18, 2025: Initial project setup with complete frontend architecture
- Implemented all page components with exceptional visual quality
- Created comprehensive admin panel with tabs for all management functions
- Added real-time odds fetching with auto-refresh
- Implemented deposit and bet placement flows with disclaimers

## Technical Decisions
1. **In-Memory Storage**: Fast prototyping, suitable for single-match friend games
2. **Session Tokens**: Simple auth without complex JWT setup
3. **Pool System**: Zero house risk, friends settle among themselves
4. **Virtual Seeds**: Admin can shape initial odds before real bets come in
5. **Material Design**: Professional, data-focused interface for betting
