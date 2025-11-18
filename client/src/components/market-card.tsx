import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { isPast } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Market, Outcome, Match } from "@shared/schema";
import { Lock } from "lucide-react";

interface MarketCardProps {
  market: Market;
  match: Match | null;
  onPlaceBet: (market: Market, outcome: Outcome) => void;
  isAuthenticated: boolean;
}

export function MarketCard({ market, match, onPlaceBet, isAuthenticated }: MarketCardProps) {
  const isLocked = isPast(new Date(market.lockTime));
  const isSettled = match && match.homeGoals !== undefined && match.awayGoals !== undefined;

  // Fetch current odds
  const { data: oddsData, isLoading } = useQuery({
    queryKey: ["/api/markets", market.id, "odds"],
    refetchInterval: isLocked ? false : 10000, // Refresh every 10s if not locked
  });

  const getOutcomeDescription = (outcome: Outcome) => {
    if (outcome.minGoals !== undefined && outcome.maxGoals !== undefined) {
      return outcome.maxGoals === null ? `${outcome.minGoals}+ goals` : `${outcome.minGoals}-${outcome.maxGoals} goals`;
    }
    if (outcome.minCards !== undefined && outcome.maxCards !== undefined) {
      return outcome.maxCards === null ? `${outcome.minCards}+ cards` : `${outcome.minCards}-${outcome.maxCards} cards`;
    }
    return null;
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-lg" data-testid={`text-market-${market.id}`}>{market.label}</CardTitle>
          {isLocked && (
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Lock className="w-3 h-3" />
              <span>Locked</span>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {market.outcomes.map((outcome) => {
            const odds = (oddsData as any)?.odds?.[outcome.id];
            const description = getOutcomeDescription(outcome);

            return (
              <div
                key={outcome.id}
                className="p-4 border rounded-md hover-elevate space-y-2"
                data-testid={`card-outcome-${outcome.id}`}
              >
                <div className="space-y-1">
                  <div className="font-semibold text-sm" data-testid={`text-outcome-label-${outcome.id}`}>
                    {outcome.label}
                  </div>
                  {description && (
                    <div className="text-xs text-muted-foreground">{description}</div>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-muted-foreground">Odds</div>
                    {isLoading ? (
                      <Skeleton className="h-6 w-16" />
                    ) : (
                      <div
                        className="text-xl font-mono font-bold"
                        data-testid={`text-odds-${outcome.id}`}
                      >
                        {odds !== null && odds !== undefined ? odds.toFixed(2) : "N/A"}
                      </div>
                    )}
                  </div>

                  {!isLocked && !isSettled && (
                    <Button
                      size="sm"
                      disabled={!isAuthenticated || !odds}
                      onClick={() => onPlaceBet(market, outcome)}
                      data-testid={`button-bet-${outcome.id}`}
                    >
                      Bet
                    </Button>
                  )}
                  {isSettled && (
                    <span className="text-xs text-muted-foreground">Settled</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
