import { randomUUID } from "crypto";
import type { Market, Outcome, Bet, Match } from "@shared/schema";

/**
 * Calculate display odds for a market (before lock).
 * Display odds use virtualSeed + real stakes to shape the pool.
 */
export function calculateDisplayOdds(
  market: Market,
  bets: Bet[],
  now: Date
): Record<string, number | null> {
  // If market is locked, display odds should reflect FINAL odds (exclude virtual seeds)
  if (!canPlaceBet(market, now)) {
    return calculateFinalOdds(market, bets);
  }
  const odds: Record<string, number | null> = {};
  
  // Calculate stake per outcome: R_j + V_j
  const stakes: Record<string, number> = {};
  let displayTotal = 0;

  // First, calculate virtual seeds
  for (const outcome of market.outcomes) {
    stakes[outcome.id] = outcome.virtualSeed;
    displayTotal += outcome.virtualSeed;
  }

  // Add real bets
  for (const bet of bets) {
    if (bet.marketId === market.id) {
      stakes[bet.outcomeId] = (stakes[bet.outcomeId] || 0) + bet.amount;
      displayTotal += bet.amount;
    }
  }

  // Calculate odds for each outcome
  for (const outcome of market.outcomes) {
    const stake = stakes[outcome.id] || 0;
    if (stake > 0 && displayTotal > 0) {
      odds[outcome.id] = displayTotal / stake;
    } else {
      odds[outcome.id] = null;
    }
  }

  return odds;
}

/**
 * Check if bets can be placed on a market.
 * Returns true if now < market.lockTime
 */
export function canPlaceBet(market: Market, now: Date): boolean {
  const lockTime = new Date(market.lockTime);
  return now < lockTime;
}

/**
 * Calculate final odds for a market (after lock).
 * Final odds use ONLY real stakes, ignoring virtual seeds.
 */
export function calculateFinalOdds(
  market: Market,
  bets: Bet[]
): Record<string, number | null> {
  const odds: Record<string, number | null> = {};
  
  // Calculate real stakes per outcome (no virtual seeds)
  const stakes: Record<string, number> = {};
  let realTotal = 0;

  for (const bet of bets) {
    if (bet.marketId === market.id) {
      stakes[bet.outcomeId] = (stakes[bet.outcomeId] || 0) + bet.amount;
      realTotal += bet.amount;
    }
  }

  // Calculate odds for each outcome
  for (const outcome of market.outcomes) {
    const stake = stakes[outcome.id] || 0;
    if (stake > 0 && realTotal > 0) {
      odds[outcome.id] = realTotal / stake;
    } else {
      odds[outcome.id] = null;
    }
  }

  return odds;
}

/**
 * Determine the winning outcome for a market based on match results.
 */
export function getWinningOutcomeIdForMarket(
  market: Market,
  match: Match
): string | null {
  switch (market.type) {
    case "YES_NO": {
      if (market.resultYesNo === undefined) return null;
      const winningCode = market.resultYesNo ? "YES" : "NO";
      const winner = market.outcomes.find((o) => o.code === winningCode);
      return winner?.id || null;
    }
    case "NUMERIC": {
      if (market.resultNumber === undefined) return null;
      const value = market.resultNumber;
      const winner = market.outcomes.find((o) => {
        const min = (o.minGoals as number | undefined) ?? undefined;
        const max = (o.maxGoals as number | null | undefined);
        const meetsMin = min === undefined ? false : value >= min;
        const meetsMax = max === null || max === undefined ? true : value <= max;
        return meetsMin && meetsMax;
      });
      return winner?.id || null;
    }
    case "MATCH_RESULT": {
      if (match.homeGoals === undefined || match.awayGoals === undefined) {
        return null;
      }
      
      let winningCode: "HOME" | "DRAW" | "AWAY";
      if (match.homeGoals > match.awayGoals) {
        winningCode = "HOME";
      } else if (match.homeGoals < match.awayGoals) {
        winningCode = "AWAY";
      } else {
        winningCode = "DRAW";
      }

      const winner = market.outcomes.find((o) => o.code === winningCode);
      return winner?.id || null;
    }

    case "GOAL_RANGE": {
      if (match.homeGoals === undefined || match.awayGoals === undefined) {
        return null;
      }
      
      const totalGoals = match.homeGoals + match.awayGoals;
      const winner = market.outcomes.find((o) => {
        if (o.minGoals === undefined) return false;
        const meetsMin = totalGoals >= o.minGoals;
        const meetsMax = o.maxGoals === null || (o.maxGoals !== undefined && totalGoals <= o.maxGoals);
        return meetsMin && meetsMax;
      });
      return winner?.id || null;
    }

    case "FIGHT": {
      if (match.fightOccurred === undefined) {
        return null;
      }
      
      const winningCode = match.fightOccurred ? "YES" : "NO";
      const winner = market.outcomes.find((o) => o.code === winningCode);
      return winner?.id || null;
    }

    case "CARD_RANGE": {
      if (match.totalCards === undefined) {
        return null;
      }
      
      const winner = market.outcomes.find((o) => {
        if (o.minCards === undefined) return false;
        const meetsMin = match.totalCards! >= o.minCards;
        const meetsMax = o.maxCards === null || (o.maxCards !== undefined && match.totalCards! <= o.maxCards);
        return meetsMin && meetsMax;
      });
      return winner?.id || null;
    }

    case "CORNER_RANGE": {
      if (match.totalCorners === undefined) {
        return null;
      }
      const winner = market.outcomes.find((o) => {
        if ((o as any).minCorners === undefined) return false;
        const min = (o as any).minCorners as number | undefined;
        const max = (o as any).maxCorners as number | null | undefined;
        const meetsMin = min === undefined ? false : match.totalCorners! >= min;
        const meetsMax = max === null || max === undefined ? true : match.totalCorners! <= max;
        return meetsMin && meetsMax;
      });
      return winner?.id || null;
    }

    default:
      return null;
  }
}

/**
 * Settle a market and calculate payouts.
 * Returns array of payouts to be added to user balances.
 */
export function settleMarket(
  market: Market,
  bets: Bet[],
  match: Match
): { userId: string; betId: string; payout: number }[] {
  const payouts: { userId: string; betId: string; payout: number }[] = [];
  
  const winnerOutcomeId = getWinningOutcomeIdForMarket(market, match);
  if (!winnerOutcomeId) {
    return payouts; // No winner determined
  }

  const relevantBets = bets.filter((b) => b.marketId === market.id);
  const winnerBets = relevantBets.filter((b) => b.outcomeId === winnerOutcomeId);

  // Calculate totals
  const realTotal = relevantBets.reduce((sum, b) => sum + b.amount, 0);
  const winnerTotal = winnerBets.reduce((sum, b) => sum + b.amount, 0);

  if (winnerTotal === 0) {
    // No one bet on the winning outcome - no payouts
    return payouts;
  }

  // Calculate payout for each winning bet
  for (const bet of winnerBets) {
    const payout = (bet.amount / winnerTotal) * realTotal;
    payouts.push({
      userId: bet.userId,
      betId: bet.id,
      payout,
    });
  }

  return payouts;
}

/**
 * Create a new bet with odds locked at placement time.
 * Assumes caller has verified: user is authenticated, user has sufficient balance.
 */
export function placeBet(
  existingBets: Bet[],
  newBetInput: {
    userId: string;
    matchId: string;
    marketId: string;
    outcomeId: string;
    amount: number;
  },
  market: Market,
  now: Date
): Bet {
  // Check if market is still open
  if (!canPlaceBet(market, now)) {
    throw new Error("Market is closed for betting");
  }

  // Calculate current display odds
  const currentOdds = calculateDisplayOdds(market, existingBets, now);
  const oddsAtPlacement = currentOdds[newBetInput.outcomeId];

  if (oddsAtPlacement === null || oddsAtPlacement === undefined) {
    throw new Error("Cannot place bet - no odds available for this outcome");
  }

  // Create the bet
  const bet: Bet = {
    id: randomUUID(),
    userId: newBetInput.userId,
    matchId: newBetInput.matchId,
    marketId: newBetInput.marketId,
    outcomeId: newBetInput.outcomeId,
    amount: newBetInput.amount,
    oddsAtPlacement,
    createdAt: new Date().toISOString(),
  };

  return bet;
}
