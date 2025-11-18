import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertBetSchema, type Market, type Outcome } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth-context";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { TrendingUp, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface BetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  market: Market | null;
  outcome: Outcome | null;
}

export function BetDialog({ open, onOpenChange, market, outcome }: BetDialogProps) {
  const { currentUser, setAuth, token } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm({
    resolver: zodResolver(insertBetSchema.omit({ marketId: true, outcomeId: true })),
    defaultValues: {
      amount: 0,
    },
  });

  // Fetch current odds when dialog opens
  const { data: oddsData, refetch: refetchOdds } = useQuery({
    queryKey: ["/api/markets", market?.id, "odds"],
    enabled: open && !!market,
  });

  useEffect(() => {
    if (open && market) {
      refetchOdds();
    }
  }, [open, market, refetchOdds]);

  const currentOdds = outcome && (oddsData as any)?.odds ? (oddsData as any).odds[outcome.id] : null;
  const potentialPayout = form.watch("amount") && currentOdds 
    ? form.watch("amount") * currentOdds 
    : 0;

  const handlePlaceBet = async (data: { amount: number }) => {
    if (!market || !outcome) return;

    setIsLoading(true);
    try {
      const response = await apiRequest<{ user: any; bet: any }>("POST", "/api/bets", {
        marketId: market.id,
        outcomeId: outcome.id,
        amount: data.amount,
      });
      
      if (currentUser && token) {
        setAuth(response.user, token);
      }

      // Refresh user's bets list
      queryClient.invalidateQueries({ queryKey: ["/api/my-bets"] });
      // Refresh odds for this market so My Bets shows current odds immediately
      queryClient.invalidateQueries({ queryKey: ["/api/markets", market.id, "odds"] });

      toast({
        title: "Bet placed!",
        description: `€${data.amount.toFixed(2)} on ${outcome.label} at odds ${response.bet.oddsAtPlacement.toFixed(2)}`,
      });
      
      onOpenChange(false);
      form.reset();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Bet failed",
        description: error.message || "Unable to place bet.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!market || !outcome) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="dialog-bet">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5" />
            Place Bet
          </DialogTitle>
          <DialogDescription>
            {market.label} - {outcome.label}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-muted rounded-md">
            <span className="text-sm text-muted-foreground">Current Odds</span>
            <span className="text-2xl font-mono font-semibold">
              {currentOdds ? currentOdds.toFixed(2) : "N/A"}
            </span>
          </div>

          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              Odds can change due to the pool system. By placing this bet, you accept the odds shown now
              and understand that final odds at settlement may differ.
            </AlertDescription>
          </Alert>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handlePlaceBet)} className="space-y-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stake Amount (€)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={currentUser?.balance || 0}
                        placeholder="0.00"
                        data-testid="input-bet-amount"
                        {...field}
                        onChange={(e) => field.onChange(parseFloat(e.target.value))}
                      />
                    </FormControl>
                    <div className="text-xs text-muted-foreground">
                      Available balance: €{currentUser?.balance.toFixed(2) || "0.00"}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {potentialPayout > 0 && (
                <div className="flex items-center justify-between p-3 bg-primary/10 rounded-md">
                  <span className="text-sm font-medium">Potential Payout</span>
                  <span className="text-lg font-mono font-bold text-primary">
                    €{potentialPayout.toFixed(2)}
                  </span>
                </div>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={isLoading || !currentOdds || form.watch("amount") <= 0}
                data-testid="button-confirm-bet"
              >
                {isLoading ? "Placing bet..." : "Confirm Bet"}
              </Button>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
