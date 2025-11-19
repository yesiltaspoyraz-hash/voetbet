import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Save, DollarSign, Users, Settings as SettingsIcon, CheckCircle } from "lucide-react";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function AdminPage() {
  const [, setLocation] = useLocation();
  const { currentUser } = useAuth();
  const { toast } = useToast();

  // Check if user is admin
  if (!currentUser?.isAdmin) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Access Denied</CardTitle>
            <CardDescription>You must be an admin to access this page.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => setLocation("/")} className="w-full">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold">Admin Panel</h1>
              <p className="text-sm text-muted-foreground">Manage match, markets, and users</p>
            </div>
            <Button variant="outline" onClick={() => setLocation("/")} data-testid="button-back-home">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Match
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container max-w-7xl mx-auto px-4 py-6">
        <Tabs defaultValue="match" className="space-y-6">
          <TabsList className="grid w-full grid-cols-2 lg:grid-cols-5">
            <TabsTrigger value="match" data-testid="tab-match">Match Config</TabsTrigger>
            <TabsTrigger value="seeds" data-testid="tab-seeds">Virtual Seeds</TabsTrigger>
            <TabsTrigger value="users" data-testid="tab-users">Users</TabsTrigger>
            <TabsTrigger value="deposits" data-testid="tab-deposits">Deposits</TabsTrigger>
            <TabsTrigger value="bets" data-testid="tab-bets">Bets</TabsTrigger>
            <TabsTrigger value="settle" data-testid="tab-settle">Settlement</TabsTrigger>
          </TabsList>

          <TabsContent value="match">
            <MatchConfigTab />
          </TabsContent>

          <TabsContent value="seeds">
            <VirtualSeedsTab />
          </TabsContent>

          <TabsContent value="users">
            <UsersTab />
          </TabsContent>

          <TabsContent value="deposits">
            <DepositsTab />
          </TabsContent>

          <TabsContent value="bets">
            <BetsTab />
          </TabsContent>

          <TabsContent value="settle">
            <SettlementTab />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function MatchConfigTab() {
  const { toast } = useToast();
  const { data: config, isLoading, refetch } = useQuery<{ match: any; markets: any[] }>({
    queryKey: ["/api/admin/config"],
  });

  const [formData, setFormData] = useState({
    homeTeam: "",
    awayTeam: "",
    startTime: "",
    lockTime: "",
  });

  useEffect(() => {
    if (config?.match) {
      setFormData({
        homeTeam: config.match.homeTeam || "",
        awayTeam: config.match.awayTeam || "",
        startTime: config.match.startTime ? config.match.startTime.slice(0, 16) : "",
        lockTime: config.match.lockTime ? config.match.lockTime.slice(0, 16) : "",
      });
    }
  }, [config]);

  const updateMatchMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      // Send the raw datetime-local strings to avoid timezone conversions
      return apiRequest("POST", "/api/admin/match-config", {
        ...data,
        startTime: data.startTime,
        lockTime: data.lockTime,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/match"] });
      refetch();
      toast({ title: "Match updated", description: "Match configuration saved successfully." });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: error.message || "Could not update match configuration.",
      });
    },
  });

  const resetMutation = useMutation({
    mutationFn: async () => apiRequest("POST", "/api/admin/reset"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/match"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/bets"] });
      queryClient.invalidateQueries({ queryKey: ["/api/my-bets"] });
      refetch();
      toast({ title: "Reset complete", description: "Match and bet data cleared." });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Reset failed", description: error.message || "Could not reset data." });
    },
  });

  if (isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  // Fallback: if no match/markets, show reseed button
  if (!config?.match || !config?.markets?.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Match & Markets Missing</CardTitle>
          <CardDescription>
            No match or markets found. Click below to reseed defaults.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            onClick={() => resetMutation.mutate()}
            disabled={resetMutation.isPending}
            variant="default"
            data-testid="button-reseed-defaults"
          >
            Reseed Default Match & Markets
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SettingsIcon className="w-5 h-5" />
          Match Configuration
        </CardTitle>
        <CardDescription>Configure match details and timing</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="homeTeam">Home Team</Label>
            <Input
              id="homeTeam"
              value={formData.homeTeam}
              onChange={(e) => setFormData({ ...formData, homeTeam: e.target.value })}
              placeholder="Enter home team name"
              data-testid="input-home-team"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="awayTeam">Away Team</Label>
            <Input
              id="awayTeam"
              value={formData.awayTeam}
              onChange={(e) => setFormData({ ...formData, awayTeam: e.target.value })}
              placeholder="Enter away team name"
              data-testid="input-away-team"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="startTime">Match Start Time</Label>
            <Input
              id="startTime"
              type="datetime-local"
              value={formData.startTime}
              onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
              data-testid="input-start-time"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lockTime">Betting Lock Time</Label>
            <Input
              id="lockTime"
              type="datetime-local"
              value={formData.lockTime}
              onChange={(e) => setFormData({ ...formData, lockTime: e.target.value })}
              data-testid="input-lock-time"
            />
          </div>
        </div>

        <Button
          onClick={() => updateMatchMutation.mutate(formData)}
          disabled={updateMatchMutation.isPending}
          data-testid="button-save-match"
        >
          <Save className="w-4 h-4 mr-2" />
          {updateMatchMutation.isPending ? "Saving..." : "Save Match Config"}
        </Button>
        <Button
          onClick={() => {
            if (!confirm("This will clear the current match, markets, bets, and deposit requests. This cannot be undone. Continue?")) return;
            resetMutation.mutate();
          }}
          disabled={resetMutation.isPending}
          variant="destructive"
          data-testid="button-reset-match"
        >
          Reset Match Data
        </Button>
      </CardContent>
    </Card>
  );
}

function VirtualSeedsTab() {
  const { toast } = useToast();
  const { data: config, isLoading } = useQuery<{ match: any; markets: any[] }>({
    queryKey: ["/api/admin/config"],
  });

  const [seeds, setSeeds] = useState<Record<string, number>>({});
  const [defs, setDefs] = useState<Record<string, any>>({});
  const [newOutcomesByMarket, setNewOutcomesByMarket] = useState<Record<string, any[]>>({});
  const [deletedOutcomeIds, setDeletedOutcomeIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (config?.markets) {
      const initialSeeds: Record<string, number> = {};
      const initialDefs: Record<string, any> = {};
      config.markets.forEach((market) => {
        market.outcomes.forEach((outcome: any) => {
          initialSeeds[outcome.id] = outcome.virtualSeed || 0;
          initialDefs[outcome.id] = {
            label: outcome.label || "",
            minGoals: outcome.minGoals ?? undefined,
            maxGoals: outcome.maxGoals ?? undefined,
            minCards: outcome.minCards ?? undefined,
            maxCards: outcome.maxCards ?? undefined,
            minCorners: outcome.minCorners ?? undefined,
            maxCorners: outcome.maxCorners ?? undefined,
            code: outcome.code,
          };
        });
      });
      setSeeds(initialSeeds);
      setDefs(initialDefs);
      setNewOutcomesByMarket({});
      setDeletedOutcomeIds(new Set());
    }
  }, [config]);

  const updateSeedsMutation = useMutation({
    mutationFn: async (seedsData: Record<string, number>) => {
      const seedsArray = Object.entries(seedsData).map(([outcomeId, virtualSeed]) => ({
        outcomeId,
        virtualSeed,
      }));
      return apiRequest("POST", "/api/admin/outcomes/seeds", { seeds: seedsArray });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/match"] });
      toast({ title: "Seeds updated", description: "Virtual seeds saved successfully." });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: error.message || "Could not update virtual seeds.",
      });
    },
  });

  const toggleVisibilityMutation = useMutation({
    mutationFn: async ({ marketId, hidden }: { marketId: string; hidden: boolean }) => {
      return apiRequest("POST", `/api/admin/markets/${marketId}/visibility`, { hidden });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/match"] });
      toast({ title: "Market visibility updated" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Update failed", description: error.message || "Could not update visibility." });
    },
  });

  // No per-market save; we'll orchestrate a single save at the bottom

  if (isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="space-y-4">
      {config?.markets.map((market) => (
        <Card key={market.id}>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">{market.label}</CardTitle>
                <CardDescription>Configure virtual seed amounts to shape initial odds</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor={`hidden-${market.id}`}>Hidden</Label>
                <Checkbox
                  id={`hidden-${market.id}`}
                  checked={!!market.hidden}
                  onCheckedChange={(checked) =>
                    toggleVisibilityMutation.mutate({ marketId: market.id, hidden: checked === true })
                  }
                  data-testid={`toggle-hidden-${market.id}`}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {market.outcomes.filter((o: any) => !deletedOutcomeIds.has(o.id)).map((outcome: any) => (
                <div key={outcome.id} className="space-y-2">
                  <Label htmlFor={`seed-${outcome.id}`}>{outcome.label}</Label>
                  <Input
                    id={`seed-${outcome.id}`}
                    type="number"
                    step="1"
                    min="0"
                    value={seeds[outcome.id] || 0}
                    onChange={(e) => setSeeds({ ...seeds, [outcome.id]: parseFloat(e.target.value) || 0 })}
                    data-testid={`input-seed-${outcome.id}`}
                  />
                  <div className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => setDeletedOutcomeIds(new Set(Array.from(deletedOutcomeIds).concat(outcome.id)))}>
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
              {(newOutcomesByMarket[market.id] || []).map((o, idx) => (
                <div key={`new-${market.id}-${idx}`} className="space-y-2">
                  <Label>New Outcome Label</Label>
                  <Input value={o.label} onChange={(e) => {
                    const list = [...(newOutcomesByMarket[market.id] || [])];
                    list[idx] = { ...list[idx], label: e.target.value };
                    setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                  }} />
                  <Label>Virtual Seed</Label>
                  <Input type="number" value={o.virtualSeed ?? 0} onChange={(e) => {
                    const list = [...(newOutcomesByMarket[market.id] || [])];
                    list[idx] = { ...list[idx], virtualSeed: parseFloat(e.target.value) || 0 };
                    setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                  }} />
                </div>
              ))}
            </div>

            <div className="mt-6 space-y-4">
              <div className="text-sm font-medium">Outcome Definitions</div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {market.outcomes.filter((o: any) => !deletedOutcomeIds.has(o.id)).map((outcome: any) => (
                  <div key={`def-${outcome.id}`} className="space-y-2 p-3 border rounded-md">
                    <Label htmlFor={`label-${outcome.id}`}>Label</Label>
                    <Input
                      id={`label-${outcome.id}`}
                      value={defs[outcome.id]?.label ?? ""}
                      onChange={(e) => setDefs({ ...defs, [outcome.id]: { ...defs[outcome.id], label: e.target.value } })}
                      data-testid={`input-label-${outcome.id}`}
                    />
                    {market.type === "GOAL_RANGE" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label htmlFor={`minGoals-${outcome.id}`}>Min Goals</Label>
                          <Input
                            id={`minGoals-${outcome.id}`}
                            type="number"
                            value={defs[outcome.id]?.minGoals ?? ""}
                            onChange={(e) => setDefs({ ...defs, [outcome.id]: { ...defs[outcome.id], minGoals: e.target.value === "" ? undefined : parseInt(e.target.value) } })}
                            data-testid={`input-minGoals-${outcome.id}`}
                          />
                        </div>
                        <div>
                          <Label htmlFor={`maxGoals-${outcome.id}`}>Max Goals</Label>
                          <Input
                            id={`maxGoals-${outcome.id}`}
                            type="number"
                            value={defs[outcome.id]?.maxGoals ?? ""}
                            onChange={(e) => setDefs({ ...defs, [outcome.id]: { ...defs[outcome.id], maxGoals: e.target.value === "" ? undefined : parseInt(e.target.value) } })}
                            data-testid={`input-maxGoals-${outcome.id}`}
                          />
                        </div>
                      </div>
                    )}
                    {market.type === "CARD_RANGE" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label htmlFor={`minCards-${outcome.id}`}>Min Cards</Label>
                          <Input
                            id={`minCards-${outcome.id}`}
                            type="number"
                            value={defs[outcome.id]?.minCards ?? ""}
                            onChange={(e) => setDefs({ ...defs, [outcome.id]: { ...defs[outcome.id], minCards: e.target.value === "" ? undefined : parseInt(e.target.value) } })}
                            data-testid={`input-minCards-${outcome.id}`}
                          />
                        </div>
                        <div>
                          <Label htmlFor={`maxCards-${outcome.id}`}>Max Cards (blank = 3+)</Label>
                          <Input
                            id={`maxCards-${outcome.id}`}
                            type="number"
                            value={defs[outcome.id]?.maxCards ?? ""}
                            onChange={(e) => setDefs({ ...defs, [outcome.id]: { ...defs[outcome.id], maxCards: e.target.value === "" ? null : parseInt(e.target.value) } })}
                            data-testid={`input-maxCards-${outcome.id}`}
                          />
                        </div>
                      </div>
                    )}
                    {market.type === "CORNER_RANGE" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label htmlFor={`minCorners-${outcome.id}`}>Min Corners</Label>
                          <Input
                            id={`minCorners-${outcome.id}`}
                            type="number"
                            value={defs[outcome.id]?.minCorners ?? ""}
                            onChange={(e) => setDefs({ ...defs, [outcome.id]: { ...defs[outcome.id], minCorners: e.target.value === "" ? undefined : parseInt(e.target.value) } })}
                            data-testid={`input-minCorners-${outcome.id}`}
                          />
                        </div>
                        <div>
                          <Label htmlFor={`maxCorners-${outcome.id}`}>Max Corners (blank = 10+)</Label>
                          <Input
                            id={`maxCorners-${outcome.id}`}
                            type="number"
                            value={defs[outcome.id]?.maxCorners ?? ""}
                            onChange={(e) => setDefs({ ...defs, [outcome.id]: { ...defs[outcome.id], maxCorners: e.target.value === "" ? null : parseInt(e.target.value) } })}
                            data-testid={`input-maxCorners-${outcome.id}`}
                          />
                        </div>
                      </div>
                    )}
                    <div className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setDeletedOutcomeIds(new Set(Array.from(deletedOutcomeIds).concat(outcome.id)))}>
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}

                {(newOutcomesByMarket[market.id] || []).map((o, idx) => (
                  <div key={`def-new-${market.id}-${idx}`} className="space-y-2 p-3 border rounded-md">
                    <Label>Label</Label>
                    <Input value={o.label || ""} onChange={(e) => {
                      const list = [...(newOutcomesByMarket[market.id] || [])];
                      list[idx] = { ...list[idx], label: e.target.value };
                      setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                    }} />
                    {market.type === "GOAL_RANGE" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label>Min Goals</Label>
                          <Input type="number" value={o.minGoals ?? ""} onChange={(e) => {
                            const list = [...(newOutcomesByMarket[market.id] || [])];
                            list[idx] = { ...list[idx], minGoals: e.target.value === "" ? undefined : parseInt(e.target.value) };
                            setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                          }} />
                        </div>
                        <div>
                          <Label>Max Goals</Label>
                          <Input type="number" value={o.maxGoals ?? ""} onChange={(e) => {
                            const list = [...(newOutcomesByMarket[market.id] || [])];
                            list[idx] = { ...list[idx], maxGoals: e.target.value === "" ? undefined : parseInt(e.target.value) };
                            setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                          }} />
                        </div>
                      </div>
                    )}
                    {market.type === "CARD_RANGE" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label>Min Cards</Label>
                          <Input type="number" value={o.minCards ?? ""} onChange={(e) => {
                            const list = [...(newOutcomesByMarket[market.id] || [])];
                            list[idx] = { ...list[idx], minCards: e.target.value === "" ? undefined : parseInt(e.target.value) };
                            setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                          }} />
                        </div>
                        <div>
                          <Label>Max Cards (blank = 3+)</Label>
                          <Input type="number" value={o.maxCards ?? ""} onChange={(e) => {
                            const list = [...(newOutcomesByMarket[market.id] || [])];
                            list[idx] = { ...list[idx], maxCards: e.target.value === "" ? null : parseInt(e.target.value) };
                            setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                          }} />
                        </div>
                      </div>
                    )}
                    {market.type === "CORNER_RANGE" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label>Min Corners</Label>
                          <Input type="number" value={o.minCorners ?? ""} onChange={(e) => {
                            const list = [...(newOutcomesByMarket[market.id] || [])];
                            list[idx] = { ...list[idx], minCorners: e.target.value === "" ? undefined : parseInt(e.target.value) };
                            setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                          }} />
                        </div>
                        <div>
                          <Label>Max Corners (blank = 10+)</Label>
                          <Input type="number" value={o.maxCorners ?? ""} onChange={(e) => {
                            const list = [...(newOutcomesByMarket[market.id] || [])];
                            list[idx] = { ...list[idx], maxCorners: e.target.value === "" ? null : parseInt(e.target.value) };
                            setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                          }} />
                        </div>
                      </div>
                    )}
                    <div className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => {
                        const list = [...(newOutcomesByMarket[market.id] || [])];
                        list.splice(idx, 1);
                        setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                      }}>Delete</Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-2">
                <Button variant="outline" size="sm" onClick={() => {
                  const list = [...(newOutcomesByMarket[market.id] || [])];
                  list.push({ label: "", virtualSeed: 0 });
                  setNewOutcomesByMarket({ ...newOutcomesByMarket, [market.id]: list });
                }}>Add Outcome</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}

      <SaveAllButton
        markets={config?.markets || []}
        seeds={seeds}
        defs={defs}
        newOutcomesByMarket={newOutcomesByMarket}
        deletedOutcomeIds={deletedOutcomeIds}
      />
    </div>
  );
}

function SaveAllButton({ markets, seeds, defs, newOutcomesByMarket, deletedOutcomeIds }: { markets: any[]; seeds: Record<string, number>; defs: Record<string, any>; newOutcomesByMarket: Record<string, any[]>; deletedOutcomeIds: Set<string>; }) {
  const { toast } = useToast();
  const saveMutation = useMutation({
    mutationFn: async () => {
      // 1) Delete outcomes
      for (const id of Array.from(deletedOutcomeIds)) {
        await apiRequest("DELETE", `/api/admin/outcomes/${id}`);
      }

      // 2) Add new outcomes per market
      const tempToReal: Record<string, string> = {};
      for (const market of markets) {
        const list = newOutcomesByMarket[market.id] || [];
        for (let i = 0; i < list.length; i++) {
          const n = list[i];
          const created = await apiRequest("POST", `/api/admin/markets/${market.id}/outcomes/add`, n);
          const newId = (created as any).outcome.id;
          // Move seed & defs
          if (n.virtualSeed !== undefined) {
            seeds[newId] = n.virtualSeed;
          }
          defs[newId] = {
            label: n.label,
            minGoals: n.minGoals,
            maxGoals: n.maxGoals,
            minCards: n.minCards,
            maxCards: n.maxCards,
            minCorners: n.minCorners,
            maxCorners: n.maxCorners,
          };
        }
      }

      // 3) Update definitions per market
      for (const market of markets) {
        const outcomesPayload: any[] = [];
        const outcomes = market.outcomes.filter((o: any) => !deletedOutcomeIds.has(o.id));
        for (const o of outcomes) {
          const d = defs[o.id] || {};
          const payload: any = { id: o.id, label: d.label };
          if (market.type === "GOAL_RANGE") { payload.minGoals = d.minGoals; payload.maxGoals = d.maxGoals; }
          if (market.type === "CARD_RANGE") { payload.minCards = d.minCards; payload.maxCards = d.maxCards; }
          if (market.type === "CORNER_RANGE") { payload.minCorners = d.minCorners; payload.maxCorners = d.maxCorners; }
          outcomesPayload.push(payload);
        }
        await apiRequest("POST", `/api/admin/markets/${market.id}/outcomes/definitions`, { outcomes: outcomesPayload });
      }

      // 4) Update all seeds in one go
      const seedsArray = Object.entries(seeds).map(([outcomeId, virtualSeed]) => ({ outcomeId, virtualSeed }));
      await apiRequest("POST", "/api/admin/outcomes/seeds", { seeds: seedsArray });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/config"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/match"] });
      toast({ title: "Saved", description: "All outcome changes and seeds saved." });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Save failed", description: error.message || "Could not save changes." });
    },
  });

  return (
    <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} data-testid="button-save-all">
      <Save className="w-4 h-4 mr-2" />
      {saveMutation.isPending ? "Saving..." : "Save All Changes"}
    </Button>
  );
}

function UsersTab() {
  const { toast } = useToast();
  const { data: users, isLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/users"],
  });

  const [withdrawAmounts, setWithdrawAmounts] = useState<Record<string, number>>({});
  const [depositAmounts, setDepositAmounts] = useState<Record<string, number>>({});

  const withdrawMutation = useMutation({
    mutationFn: async ({ userId, amount }: { userId: string; amount: number }) => {
      return apiRequest("POST", "/api/admin/withdraw", { userId, amount });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "Withdrawal successful", description: "User balance updated." });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Withdrawal failed",
        description: error.message || "Could not process withdrawal.",
      });
    },
  });

  const depositMutation = useMutation({
    mutationFn: async ({ userId, amount }: { userId: string; amount: number }) => {
      return apiRequest("POST", "/api/admin/deposit", { userId, amount });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "Deposit successful", description: "User balance updated." });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Deposit failed",
        description: error.message || "Could not process deposit.",
      });
    },
  });

  if (isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="w-5 h-5" />
          User Management
        </CardTitle>
        <CardDescription>View and manage user balances</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2 mb-4">
          <Button variant="outline" size="sm" onClick={() => {
            if (!confirm("Are you sure you want to clear ALL bets history? This cannot be undone.")) return;
            apiRequest("POST", "/api/admin/clear-bets").then(() => {
              queryClient.invalidateQueries({ queryKey: ["/api/admin/bets"] });
              queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
              toast({ title: "Bets cleared" });
            }).catch((err) => {
              toast({ variant: "destructive", title: "Clear failed", description: err.message || "Could not clear bets." });
            });
          }}>Clear Bets</Button>

          <Button variant="outline" size="sm" onClick={() => {
            if (!confirm("Are you sure you want to clear ALL deposit requests? This cannot be undone.")) return;
            apiRequest("POST", "/api/admin/clear-deposits").then(() => {
              queryClient.invalidateQueries({ queryKey: ["/api/admin/deposits"] });
              queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
              toast({ title: "Deposits cleared" });
            }).catch((err) => {
              toast({ variant: "destructive", title: "Clear failed", description: err.message || "Could not clear deposits." });
            });
          }}>Clear Deposits</Button>

          <Button variant="destructive" size="sm" onClick={() => {
            if (!confirm("Are you absolutely sure you want to clear ALL bets AND deposits history? This cannot be undone.")) return;
            apiRequest("POST", "/api/admin/clear-history").then(() => {
              queryClient.invalidateQueries({ queryKey: ["/api/admin/bets"] });
              queryClient.invalidateQueries({ queryKey: ["/api/admin/deposits"] });
              queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
              toast({ title: "All history cleared" });
            }).catch((err) => {
              toast({ variant: "destructive", title: "Clear failed", description: err.message || "Could not clear history." });
            });
          }}>Clear All History</Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Username</TableHead>
              <TableHead>Admin</TableHead>
              <TableHead>Balance</TableHead>
              <TableHead>Bets</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users?.map((user) => (
              <TableRow key={user.id} data-testid={`user-row-${user.id}`}>
                <TableCell className="font-medium">{user.username}</TableCell>
                <TableCell>{user.isAdmin ? "Yes" : "No"}</TableCell>
                <TableCell className="font-mono">€{user.balance.toFixed(2)}</TableCell>
                <TableCell>{user.betCount || 0}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Amount"
                        className="w-24"
                        value={depositAmounts[user.id] || ""}
                        onChange={(e) =>
                          setDepositAmounts({
                            ...depositAmounts,
                            [user.id]: parseFloat(e.target.value) || 0,
                          })
                        }
                        data-testid={`input-deposit-${user.id}`}
                      />
                      <Button
                        size="sm"
                        variant="default"
                        disabled={!depositAmounts[user.id] || depositMutation.isPending}
                        onClick={() =>
                          depositMutation.mutate({ userId: user.id, amount: depositAmounts[user.id] })
                        }
                        data-testid={`button-deposit-${user.id}`}
                      >
                        <DollarSign className="w-4 h-4 mr-1" />
                        Deposit
                      </Button>
                    </div>

                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        max={user.balance}
                        placeholder="Amount"
                        className="w-24"
                        value={withdrawAmounts[user.id] || ""}
                        onChange={(e) =>
                          setWithdrawAmounts({
                            ...withdrawAmounts,
                            [user.id]: parseFloat(e.target.value) || 0,
                          })
                        }
                        data-testid={`input-withdraw-${user.id}`}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!withdrawAmounts[user.id] || withdrawMutation.isPending}
                        onClick={() =>
                          withdrawMutation.mutate({ userId: user.id, amount: withdrawAmounts[user.id] })
                        }
                        data-testid={`button-withdraw-${user.id}`}
                      >
                        <DollarSign className="w-4 h-4 mr-1" />
                        Withdraw
                      </Button>
                    </div>
                    <div>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          if (!confirm(`Are you sure you want to delete user '${user.username}'? This cannot be undone.`)) return;
                          apiRequest("DELETE", `/api/admin/users/${user.id}`).then(() => {
                            queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
                            toast({ title: "User deleted" });
                          }).catch((err) => {
                            toast({ variant: "destructive", title: "Delete failed", description: err.message || "Could not delete user." });
                          });
                        }}
                        data-testid={`button-delete-${user.id}`}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function DepositsTab() {
  const { toast } = useToast();
  const { data: deposits, isLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/deposits"],
  });

  const approveMutation = useMutation({
    mutationFn: async (id: string) => apiRequest("POST", `/api/admin/deposits/${id}/approve`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/deposits"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/match"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me"] });
      toast({ title: "Deposit approved", description: "User balance updated." });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Approve failed", description: error.message || "Could not approve deposit." });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async (id: string) => apiRequest("POST", `/api/admin/deposits/${id}/reject`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/deposits"] });
      queryClient.invalidateQueries({ queryKey: ["/api/match"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me"] });
      toast({ title: "Deposit rejected" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", title: "Reject failed", description: error.message || "Could not reject deposit." });
    },
  });

  if (isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Deposit Requests</CardTitle>
        <CardDescription>Approve or reject user deposit requests</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Requested At</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {deposits?.map((d) => (
              <TableRow key={d.id} data-testid={`deposit-row-${d.id}`}>
                <TableCell className="font-medium">{d.username}</TableCell>
                <TableCell className="font-mono">€{d.amount.toFixed(2)}</TableCell>
                <TableCell>{d.status}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{format(new Date(d.createdAt), "PPp")}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={d.status !== "pending" || approveMutation.isPending}
                      onClick={() => approveMutation.mutate(d.id)}
                      data-testid={`button-approve-deposit-${d.id}`}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={d.status !== "pending" || rejectMutation.isPending}
                      onClick={() => rejectMutation.mutate(d.id)}
                      data-testid={`button-reject-deposit-${d.id}`}
                    >
                      Reject
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function BetsTab() {
  const { data: bets, isLoading } = useQuery<any[]>({
    queryKey: ["/api/admin/bets"],
  });

  if (isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>All Bets</CardTitle>
        <CardDescription>Overview of all placed bets</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Market</TableHead>
              <TableHead>Outcome</TableHead>
              <TableHead>Stake</TableHead>
              <TableHead>Odds</TableHead>
              <TableHead>Placed At</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bets?.map((bet) => (
              <TableRow key={bet.id} data-testid={`bet-row-${bet.id}`}>
                <TableCell className="font-medium">{bet.username}</TableCell>
                <TableCell>{bet.marketLabel}</TableCell>
                <TableCell>{bet.outcomeLabel}</TableCell>
                <TableCell className="font-mono">€{bet.amount.toFixed(2)}</TableCell>
                <TableCell className="font-mono">{bet.oddsAtPlacement.toFixed(2)}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {format(new Date(bet.createdAt), "PPp")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function SettlementTab() {
  const { toast } = useToast();
  const [formData, setFormData] = useState({
    homeGoals: 0,
    awayGoals: 0,
    fightOccurred: false,
    totalCards: 0,
    totalCorners: 0,
    totalCornersMerlijn: 0,
    opponentCoachEnteredField: false,
  });

  const settleMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      return apiRequest("POST", "/api/admin/settle", data);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/match"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/config"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({
        title: "Match settled!",
        description: `${data.payouts?.length || 0} payouts processed successfully.`,
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Settlement failed",
        description: error.message || "Could not settle match.",
      });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CheckCircle className="w-5 h-5" />
          Settle Match
        </CardTitle>
        <CardDescription>Enter final match results to settle all markets and distribute payouts</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="homeGoals">Home Team Goals</Label>
            <Input
              id="homeGoals"
              type="number"
              min="0"
              value={formData.homeGoals}
              onChange={(e) => setFormData({ ...formData, homeGoals: parseInt(e.target.value) || 0 })}
              data-testid="input-home-goals"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="awayGoals">Away Team Goals</Label>
            <Input
              id="awayGoals"
              type="number"
              min="0"
              value={formData.awayGoals}
              onChange={(e) => setFormData({ ...formData, awayGoals: parseInt(e.target.value) || 0 })}
              data-testid="input-away-goals"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="totalCards">Total Cards (Yellow + Red)</Label>
            <Input
              id="totalCards"
              type="number"
              min="0"
              value={formData.totalCards}
              onChange={(e) => setFormData({ ...formData, totalCards: parseInt(e.target.value) || 0 })}
              data-testid="input-total-cards"
            />
          </div>
          <div className="space-y-2 flex items-end">
            <div className="w-full">
              <Label htmlFor="totalCorners">Total Corners</Label>
              <Input
                id="totalCorners"
                type="number"
                min="0"
                value={formData.totalCorners}
                onChange={(e) => setFormData({ ...formData, totalCorners: parseInt(e.target.value) || 0 })}
                data-testid="input-total-corners"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="totalCornersMerlijn">Total Corners (Merlijn)</Label>
            <Input
              id="totalCornersMerlijn"
              type="number"
              min="0"
              value={formData.totalCornersMerlijn}
              onChange={(e) => setFormData({ ...formData, totalCornersMerlijn: parseInt(e.target.value) || 0 })}
              data-testid="input-total-corners-merlijn"
            />
          </div>
          <div className="space-y-2 flex items-end">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="fightOccurred"
                checked={formData.fightOccurred}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, fightOccurred: checked === true })
                }
                data-testid="checkbox-fight"
              />
              <Label htmlFor="fightOccurred" className="font-normal">
                Fight occurred during match
              </Label>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="opponentCoachEnteredField"
                checked={formData.opponentCoachEnteredField}
                onCheckedChange={(checked) => setFormData({ ...formData, opponentCoachEnteredField: checked === true })}
                data-testid="checkbox-opponent-coach"
              />
              <Label htmlFor="opponentCoachEnteredField" className="font-normal">
                Opponent Coach Entered Field
              </Label>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t">
          <Button
            onClick={() => settleMutation.mutate(formData)}
            disabled={settleMutation.isPending}
            size="lg"
            className="w-full"
            data-testid="button-settle-match"
          >
            <CheckCircle className="w-4 h-4 mr-2" />
            {settleMutation.isPending ? "Settling..." : "Settle Match & Process Payouts"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
