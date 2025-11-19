import { format, formatDistanceToNow, isPast } from "date-fns";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Match, Market } from "@shared/schema";
import { useAuth } from "@/lib/auth-context";
import { Trophy, Lock, CheckCircle, Clock } from "lucide-react";

interface MatchCardProps {
  match: Match;
}

export function MatchCard({ match }: MatchCardProps) {
  const { markets } = useAuth();
  const lockTime = new Date(match.lockTime);
  const startTime = new Date(match.startTime);
  const isLocked = isPast(lockTime);
  const isSettled = match.homeGoals !== undefined && match.awayGoals !== undefined;

  const getStatusBadge = () => {
    if (isSettled) {
      return (
        <Badge variant="default" className="gap-1" data-testid="badge-settled">
          <CheckCircle className="w-3 h-3" />
          Settled
        </Badge>
      );
    }
    if (isLocked) {
      return (
        <Badge variant="secondary" className="gap-1" data-testid="badge-locked">
          <Lock className="w-3 h-3" />
          Locked
        </Badge>
      );
    }
    return (
      <Badge variant="default" className="gap-1 bg-green-600 hover:bg-green-700" data-testid="badge-open">
        <Clock className="w-3 h-3" />
        Open for Betting
      </Badge>
    );
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="bg-muted/50 pb-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            <span className="text-sm font-medium text-muted-foreground">Match</span>
          </div>
          {getStatusBadge()}
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        <div className="space-y-4">
          {/* Teams */}
          <div className="text-center space-y-2">
            <div className="flex items-center justify-center gap-4 flex-wrap">
              <h2 className="text-2xl font-bold" data-testid="text-home-team">{match.homeTeam}</h2>
              <span className="text-xl text-muted-foreground font-medium">vs</span>
              <h2 className="text-2xl font-bold" data-testid="text-away-team">{match.awayTeam}</h2>
            </div>
            
            {/* Final Score if settled */}
            {isSettled && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <span className="text-3xl font-mono font-bold text-primary" data-testid="text-final-score">
                  {match.homeGoals} - {match.awayGoals}
                </span>
              </div>
            )}
          </div>

          {/* Match Times */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="text-center p-3 bg-muted/30 rounded-md">
              <div className="text-xs text-muted-foreground mb-1">Match Start</div>
              <div className="font-medium text-sm" data-testid="text-start-time">
                {format(startTime, "PPp")}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {isPast(startTime) ? "Started" : formatDistanceToNow(startTime, { addSuffix: true })}
              </div>
            </div>
            
            <div className="text-center p-3 bg-muted/30 rounded-md">
              <div className="text-xs text-muted-foreground mb-1">Betting Locks</div>
              <div className="font-medium text-sm" data-testid="text-lock-time">
                {format(lockTime, "PPp")}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {isLocked ? "Locked" : formatDistanceToNow(lockTime, { addSuffix: true })}
              </div>
            </div>
          </div>

          {/* Additional match info if settled */}
          {isSettled && (
            <div className="grid grid-cols-2 gap-2 pt-2 text-sm">
              {match.fightOccurred !== undefined && (
                <div className="p-2 bg-muted/20 rounded text-center">
                  <div className="text-xs text-muted-foreground">Fight</div>
                  <div className="font-semibold">{match.fightOccurred ? "Yes" : "No"}</div>
                </div>
              )}
              {match.totalCards !== undefined && (
                <div className="p-2 bg-muted/20 rounded text-center">
                  <div className="text-xs text-muted-foreground">Total Cards</div>
                  <div className="font-semibold">{match.totalCards}</div>
                </div>
              )}
              {match.totalCorners !== undefined && (
                <div className="p-2 bg-muted/20 rounded text-center">
                  <div className="text-xs text-muted-foreground">Total Corners</div>
                  <div className="font-semibold">{match.totalCorners}</div>
                </div>
              )}
              {match.totalCornersMerlijn !== undefined && (
                <div className="p-2 bg-muted/20 rounded text-center">
                  <div className="text-xs text-muted-foreground">Corners (Merlijn)</div>
                  <div className="font-semibold">{match.totalCornersMerlijn}</div>
                </div>
              )}
              {match.opponentCoachEnteredField !== undefined && (
                <div className="p-2 bg-muted/20 rounded text-center">
                  <div className="text-xs text-muted-foreground">Opponent Coach Entered Field</div>
                  <div className="font-semibold">{match.opponentCoachEnteredField ? "Yes" : "No"}</div>
                </div>
              )}
            </div>
          )}

          {/* Additional info: always show market results if available */}
          {(markets || []).some((m: Market) => m.resultYesNo !== undefined || m.resultNumber !== undefined) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-sm">
              {markets.map((m: Market) => {
                if (m.resultYesNo === undefined && m.resultNumber === undefined) return null;
                // Avoid duplicate display if this is the Opponent Coach market and we already show match field
                if (match.opponentCoachEnteredField !== undefined && (m.label || "").toLowerCase().includes("opponent coach enters field")) {
                  return null;
                }
                return (
                  <div key={m.id} className="p-2 bg-muted/20 rounded text-center">
                    <div className="text-xs text-muted-foreground">{m.label}</div>
                    <div className="font-semibold">{m.resultYesNo !== undefined ? (m.resultYesNo ? "Yes" : "No") : m.resultNumber}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
