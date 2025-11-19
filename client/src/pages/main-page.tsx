import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { useQuery, useQueries } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MatchCard } from "@/components/match-card";
import { MarketCard } from "@/components/market-card";
import { DepositDialog } from "@/components/deposit-dialog";
import { BetDialog } from "@/components/bet-dialog";
import type { Market, Outcome, Bet } from "@shared/schema";
import { LogOut, Settings, Wallet, LogIn } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";

export default function MainPage() {
  const [, setLocation] = useLocation();
  const { currentUser, logout, match, markets, isLoadingMatch } = useAuth();
  const [depositDialogOpen, setDepositDialogOpen] = useState(false);
  const [betDialogOpen, setBetDialogOpen] = useState(false);
  const [selectedMarket, setSelectedMarket] = useState<Market | null>(null);
  const [selectedOutcome, setSelectedOutcome] = useState<Outcome | null>(null);

  // Fetch user's bets if logged in
  const { data: userBets } = useQuery<Bet[]>({
    queryKey: ["/api/my-bets"],
    enabled: !!currentUser,
  });

  // Fetch current odds for markets referenced by the user's bets.
  // useQueries lets us fetch multiple market odds and React Query will dedupe requests.
  const marketIds = (userBets || []).length ? Array.from(new Set(userBets.map((b) => b.marketId))) : [];
  const oddsQueries = useQueries({
    queries: marketIds.map((id) => ({
      queryKey: ["/api/markets", id, "odds"],
      refetchInterval: 10000,
      enabled: !!currentUser,
    })),
  });

  const oddsByMarket: Record<string, Record<string, number>> = {};
  oddsQueries.forEach((q, idx) => {
    const mid = marketIds[idx];
    if (q.data && (q.data as any).odds) {
      oddsByMarket[mid] = (q.data as any).odds;
    }
  });

  const handlePlaceBet = (market: Market, outcome: Outcome) => {
    if (!currentUser) {
      setLocation("/auth");
      return;
    }
    setSelectedMarket(market);
    setSelectedOutcome(outcome);
    setBetDialogOpen(true);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <a href="/" className="inline-block">
                <img src="/logo.svg" alt="Voetbet" className="h-8 sm:h-10" />
              </a>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {currentUser ? (
                <>
                  <div className="flex items-center gap-2 px-3 py-2 bg-muted rounded-md">
                    <Wallet className="w-4 h-4 text-primary" />
                    <span className="text-sm font-medium">Balance:</span>
                    <span className="font-mono font-bold" data-testid="text-balance">
                      €{currentUser.balance.toFixed(2)}
                    </span>
                  </div>
                  
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => setDepositDialogOpen(true)}
                    data-testid="button-deposit"
                  >
                    <Wallet className="w-4 h-4 mr-2" />
                    Deposit
                  </Button>

                  {currentUser.isAdmin && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setLocation("/admin")}
                      data-testid="button-admin"
                    >
                      <Settings className="w-4 h-4 mr-2" />
                      Admin
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={logout}
                    data-testid="button-logout"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Logout
                  </Button>
                </>
              ) : (
                <Button
                  variant="default"
                  onClick={() => setLocation("/auth")}
                  data-testid="button-login-register"
                >
                  <LogIn className="w-4 h-4 mr-2" />
                  Login / Register to Bet
                </Button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Match Info */}
        {isLoadingMatch ? (
          <Skeleton className="h-64 w-full" />
        ) : match ? (
          <MatchCard match={match} />
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              No match configured yet. Check back later!
            </CardContent>
          </Card>
        )}

        {/* Markets */}
        {isLoadingMatch ? (
          <div className="space-y-4">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : markets.length > 0 ? (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold">Markets</h2>
            <div className="space-y-4">
              {markets.map((market) => (
                <MarketCard
                  key={market.id}
                  market={market}
                  match={match}
                  onPlaceBet={handlePlaceBet}
                  isAuthenticated={!!currentUser}
                />
              ))}
            </div>
          </div>
        ) : null}

        {/* My Bets Section */}
        {currentUser && userBets && userBets.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>My Bets</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {userBets.map((bet) => {
                  const market = markets.find((m) => m.id === bet.marketId);
                  const outcome = market?.outcomes.find((o) => o.id === bet.outcomeId);
                  
                  return (
                    <div
                      key={bet.id}
                      className="flex items-center justify-between p-3 border rounded-md"
                      data-testid={`bet-${bet.id}`}
                    >
                      <div className="space-y-1">
                        <div className="font-semibold text-sm">
                          {market?.label} - {outcome?.label}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {format(new Date(bet.createdAt), "PPp")}
                        </div>
                      </div>
                      <div className="text-right space-y-1">
                        <div className="text-sm">
                          <span className="text-muted-foreground">Stake:</span>{" "}
                          <span className="font-mono font-semibold">€{bet.amount.toFixed(2)}</span>
                        </div>
                        <div className="text-sm">
                          {(() => {
                            const marketObj = markets.find((m) => m.id === bet.marketId);
                            const locked = marketObj ? new Date(marketObj.lockTime) <= new Date() : false;
                            const currentOdds = oddsByMarket[bet.marketId]?.[bet.outcomeId];
                            return (
                              <>
                                <span className="text-muted-foreground">{locked ? "Final odds:" : "Odds:"}</span>{" "}
                                <span className="font-mono font-semibold">{(currentOdds ?? bet.oddsAtPlacement).toFixed(2)}</span>
                                {locked && <span className="ml-2"><Badge variant="secondary">Locked</Badge></span>}
                              </>
                            );
                          })()}
                        </div>
                        {bet.status === "pending" && (() => {
                          const marketObj = markets.find((m) => m.id === bet.marketId);
                          const locked = marketObj ? new Date(marketObj.lockTime) <= new Date() : false;
                          const displayOdds = oddsByMarket[bet.marketId]?.[bet.outcomeId] ?? bet.oddsAtPlacement;
                          return (
                            <div className="space-y-1">
                              <Badge variant="secondary">{locked ? "Locked" : "Pending"}</Badge>
                              <div className="text-xs text-muted-foreground">
                                {locked ? "Final potential:" : "Potential:"} €{(bet.amount * displayOdds).toFixed(2)}
                              </div>
                            </div>
                          );
                        })()}
                        {bet.status === "won" && (
                          <div>
                            <Badge className="bg-green-600 text-white">Won</Badge>
                            <div className="text-xs text-muted-foreground">Payout: €{(bet.payout || 0).toFixed(2)}</div>
                          </div>
                        )}
                        {bet.status === "lost" && (
                          <div>
                            <Badge className="bg-red-600 text-white">Lost</Badge>
                            <div className="text-xs text-muted-foreground">Lost: €{bet.amount.toFixed(2)}</div>
                          </div>
                        )}
                        {bet.status === undefined && (
                          <div className="text-xs text-muted-foreground">
                            Potential: €{(
                              bet.amount * (oddsByMarket[bet.marketId]?.[bet.outcomeId] ?? bet.oddsAtPlacement)
                            ).toFixed(2)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      {/* Dialogs */}
      <DepositDialog open={depositDialogOpen} onOpenChange={setDepositDialogOpen} />
      <BetDialog
        open={betDialogOpen}
        onOpenChange={setBetDialogOpen}
        market={selectedMarket}
        outcome={selectedOutcome}
      />
    </div>
  );
}
