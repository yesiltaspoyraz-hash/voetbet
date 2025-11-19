import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage, storageMode } from "./storage";
import { authMiddleware, adminMiddleware, toPublicUser } from "./auth-middleware";
import {
  calculateDisplayOdds,
  calculateFinalOdds,
  placeBet,
  settleMarket,
} from "./betting-engine";

export async function registerRoutes(app: Express): Promise<Server> {
  // ========== PUBLIC ROUTES (No auth required) ==========

  /**
   * GET /api/health
   * Simple health check for uptime monitors / Render
   */
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", storageMode });
  });

  /**
   * GET /api/match
   * Returns the single match with all its markets and outcomes
   */
  app.get("/api/match", async (req, res) => {
    try {
      const match = await storage.getMatch();
      const markets = (await storage.getAllMarkets()).filter((m) => !m.hidden);
      
      res.json({
        match,
        markets,
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to fetch match data" });
    }
  });

  /**
   * GET /api/markets/:marketId/odds
   * Returns current display odds for a market
   */
  app.get("/api/markets/:marketId/odds", async (req, res) => {
    try {
      const { marketId } = req.params;
      const market = await storage.getMarket(marketId);
      
      if (!market) {
        return res.status(404).json({ message: "Market not found" });
      }

      const bets = await storage.getBetsByMarket(marketId);
      const odds = calculateDisplayOdds(market, bets, new Date());
      
      res.json({ odds });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to calculate odds" });
    }
  });

  // ========== AUTH ROUTES ==========
  /**
   * GET /api/me
   * Returns the currently authenticated user's public info
   */
  app.get("/api/me", authMiddleware, async (req, res) => {
    try {
      const user = req.user!;
      res.json({ user: toPublicUser(user) });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to fetch profile" });
    }
  });

  /**
   * POST /api/register
   * Create a new user account
   * Body: { username, password }
   */
  app.post("/api/register", async (req, res) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
      }

      if (username.length < 3) {
        return res.status(400).json({ message: "Username must be at least 3 characters" });
      }

      if (password.length < 4) {
        return res.status(400).json({ message: "Password must be at least 4 characters" });
      }

      const user = await storage.createUser(username, password);
      const session = await storage.createSession(user.id);

      res.status(201).json({
        user: toPublicUser(user),
        token: session.token,
      });
    } catch (error: any) {
      if (error.message.includes("already exists")) {
        return res.status(409).json({ message: error.message });
      }
      res.status(500).json({ message: error.message || "Registration failed" });
    }
  });

  /**
   * POST /api/login
   * Authenticate a user
   * Body: { username, password }
   */
  app.post("/api/login", async (req, res) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
      }

      const user = await storage.getUserByUsername(username);
      
      if (!user || user.passwordHash !== password) {
        return res.status(401).json({ message: "Invalid username or password" });
      }

      const session = await storage.createSession(user.id);

      res.json({
        user: toPublicUser(user),
        token: session.token,
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Login failed" });
    }
  });

  // ========== PROTECTED USER ROUTES ==========

  /**
   * POST /api/deposit
   * Add virtual balance to user account
   * Body: { amount, acceptedDisclaimer }
   */
  app.post("/api/deposit", authMiddleware, async (req, res) => {
    try {
      const { amount, acceptedDisclaimer } = req.body;
      const user = req.user!;

      if (typeof amount !== "number" || amount <= 0) {
        return res.status(400).json({ message: "Amount must be a positive number" });
      }

      if (acceptedDisclaimer !== true) {
        return res.status(400).json({ message: "You must accept the disclaimer" });
      }

      // Create deposit request (pending approval)
      const deposit = await storage.createDeposit({
        userId: user.id,
        amount,
        acceptedDisclaimer,
      });

      // Do NOT auto-credit balance. Admin must approve the deposit.
      res.status(201).json({ deposit });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Deposit failed" });
    }
  });

  /**
   * GET /api/admin/deposits
   * List all deposit requests (admin only)
   */
  app.get("/api/admin/deposits", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const deposits = await storage.getAllDeposits();
      const users = await storage.getAllUsers();

      const enriched = deposits.map((d) => ({
        ...d,
        username: users.find((u) => u.id === d.userId)?.username || "Unknown",
      }));

      res.json(enriched);
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to fetch deposits" });
    }
  });

  /**
   * POST /api/admin/deposits/:id/approve
   * Approve a deposit request and credit user balance
   */
  app.post("/api/admin/deposits/:id/approve", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const deposit = await storage.getDepositById(id);
      if (!deposit) return res.status(404).json({ message: "Deposit not found" });
      if (deposit.status === "approved") return res.status(400).json({ message: "Deposit already approved" });

      // Mark deposit approved
      const updatedDeposit = await storage.updateDepositStatus(id, "approved");

      // Credit user balance
      const user = await storage.getUser(deposit.userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      const newBalance = user.balance + deposit.amount;
      const updatedUser = await storage.updateUserBalance(user.id, newBalance);

      res.json({ deposit: updatedDeposit, user: toPublicUser(updatedUser!) });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to approve deposit" });
    }
  });

  /**
   * POST /api/admin/deposits/:id/reject
   * Reject a deposit request
   */
  app.post("/api/admin/deposits/:id/reject", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const deposit = await storage.getDepositById(id);
      if (!deposit) return res.status(404).json({ message: "Deposit not found" });
      if (deposit.status === "rejected") return res.status(400).json({ message: "Deposit already rejected" });

      const updatedDeposit = await storage.updateDepositStatus(id, "rejected");
      res.json({ deposit: updatedDeposit });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to reject deposit" });
    }
  });

  /**
   * POST /api/bets
   * Place a bet on an outcome
   * Body: { marketId, outcomeId, amount }
   */
  app.post("/api/bets", authMiddleware, async (req, res) => {
    try {
      const { marketId, outcomeId, amount } = req.body;
      const user = req.user!;

      if (typeof amount !== "number" || amount <= 0) {
        return res.status(400).json({ message: "Amount must be a positive number" });
      }

      if (user.balance < amount) {
        return res.status(400).json({ message: "Insufficient balance" });
      }

      const market = await storage.getMarket(marketId);
      if (!market) {
        return res.status(404).json({ message: "Market not found" });
      }
      if ((market as any).hidden) {
        return res.status(403).json({ message: "Market is hidden" });
      }

      const outcome = market.outcomes.find((o) => o.id === outcomeId);
      if (!outcome) {
        return res.status(404).json({ message: "Outcome not found" });
      }

      const match = await storage.getMatch();
      if (!match) {
        return res.status(404).json({ message: "Match not found" });
      }

      // Get existing bets for odds calculation
      const existingBets = await storage.getBetsByMarket(marketId);

      // Use betting engine to create bet with odds locked
      const bet = placeBet(
        existingBets,
        {
          userId: user.id,
          matchId: match.id,
          marketId,
          outcomeId,
          amount,
        },
        market,
        new Date()
      );

      // Deduct amount from user balance
      const newBalance = user.balance - amount;
      const updatedUser = await storage.updateUserBalance(user.id, newBalance);

      if (!updatedUser) {
        return res.status(500).json({ message: "Failed to update balance" });
      }

      // Store the bet
      const createdBet = await storage.createBet({
        userId: bet.userId,
        matchId: bet.matchId,
        marketId: bet.marketId,
        outcomeId: bet.outcomeId,
        amount: bet.amount,
        oddsAtPlacement: bet.oddsAtPlacement,
      });

      res.status(201).json({
        user: toPublicUser(updatedUser),
        bet: createdBet,
      });
    } catch (error: any) {
      res.status(400).json({ message: error.message || "Failed to place bet" });
    }
  });

  /**
   * GET /api/my-bets
   * Get all bets for the current user
   */
  app.get("/api/my-bets", authMiddleware, async (req, res) => {
    try {
      const user = req.user!;
      const bets = await storage.getBetsByUser(user.id);
      res.json(bets);
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to fetch bets" });
    }
  });

  // ========== ADMIN ROUTES ==========

  /**
   * GET /api/admin/users
   * Get all users with bet counts
   */
  app.get("/api/admin/users", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const users = await storage.getAllUsers();
      const allBets = await storage.getAllBets();

      const usersWithBetCount = users.map((user) => {
        const betCount = allBets.filter((b) => b.userId === user.id).length;
        return {
          ...toPublicUser(user),
          betCount,
        };
      });

      res.json(usersWithBetCount);
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to fetch users" });
    }
  });

  /**
   * DELETE /api/admin/users/:userId
   * Delete a user (admin only). Server will refuse if user has bets or deposits.
   */
  app.delete("/api/admin/users/:userId", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { userId } = req.params;
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      if (user.isAdmin) return res.status(400).json({ message: "Cannot delete admin user" });
      // Cascade delete: remove user and their history
      await storage.deleteUser(userId);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ message: error.message || "Failed to delete user" });
    }
  });

  /**
   * POST /api/admin/clear-bets
   * Remove all bets history.
   */
  app.post("/api/admin/clear-bets", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      await storage.clearBets();
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to clear bets" });
    }
  });

  /**
   * POST /api/admin/clear-deposits
   * Remove all deposit history.
   */
  app.post("/api/admin/clear-deposits", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      await storage.clearDeposits();
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to clear deposits" });
    }
  });

  /**
   * POST /api/admin/clear-history
   * Remove both bets and deposits history.
   */
  app.post("/api/admin/clear-history", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      await storage.clearBets();
      await storage.clearDeposits();
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to clear history" });
    }
  });

  /**
   * POST /api/admin/withdraw
   * Withdraw funds from a user's balance
   * Body: { userId, amount }
   */
  app.post("/api/admin/withdraw", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { userId, amount } = req.body;

      if (typeof amount !== "number" || amount <= 0) {
        return res.status(400).json({ message: "Amount must be a positive number" });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      if (user.balance < amount) {
        return res.status(400).json({ message: "User has insufficient balance" });
      }

      const newBalance = user.balance - amount;
      const updatedUser = await storage.updateUserBalance(userId, newBalance);

      if (!updatedUser) {
        return res.status(500).json({ message: "Failed to update balance" });
      }

      res.json({
        user: toPublicUser(updatedUser),
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Withdrawal failed" });
    }
  });

  /**
   * POST /api/admin/deposit
   * Credit funds to a user's balance (admin controlled)
   * Body: { userId, amount }
   */
  app.post("/api/admin/deposit", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { userId, amount } = req.body;

      if (typeof amount !== "number" || amount <= 0) {
        return res.status(400).json({ message: "Amount must be a positive number" });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const newBalance = user.balance + amount;
      const updatedUser = await storage.updateUserBalance(userId, newBalance);

      if (!updatedUser) {
        return res.status(500).json({ message: "Failed to update balance" });
      }

      res.json({ user: toPublicUser(updatedUser) });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Deposit failed" });
    }
  });

  /**
   * GET /api/admin/bets
   * Get all bets with user and market details
   */
  app.get("/api/admin/bets", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const bets = await storage.getAllBets();
      const users = await storage.getAllUsers();
      const markets = await storage.getAllMarkets();

      const enrichedBets = bets.map((bet) => {
        const user = users.find((u) => u.id === bet.userId);
        const market = markets.find((m) => m.id === bet.marketId);
        const outcome = market?.outcomes.find((o) => o.id === bet.outcomeId);

        return {
          ...bet,
          username: user?.username || "Unknown",
          marketLabel: market?.label || "Unknown",
          outcomeLabel: outcome?.label || "Unknown",
        };
      });

      res.json(enrichedBets);
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to fetch bets" });
    }
  });

  /**
   * GET /api/admin/config
   * Get match and markets configuration
   */
  app.get("/api/admin/config", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const match = await storage.getMatch();
      const markets = await storage.getAllMarkets();

      res.json({
        match,
        markets,
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to fetch config" });
    }
  });

  /**
   * POST /api/admin/match-config
   * Update match configuration
   * Body: { homeTeam, awayTeam, startTime, lockTime }
   */
  app.post("/api/admin/match-config", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { homeTeam, awayTeam, startTime, lockTime } = req.body;
      console.log('routes: received match-config', { homeTeam, awayTeam, startTime, lockTime });

      const match = await storage.updateMatch({
        homeTeam,
        awayTeam,
        startTime,
        lockTime,
      });

      // Also update market lock times
      const markets = await storage.getAllMarkets();
      for (const market of markets) {
        market.lockTime = lockTime;
      }

      res.json({ match });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to update match config" });
    }
  });

  /**
   * POST /api/admin/outcomes/seeds
   * Update virtual seeds for outcomes
   * Body: { seeds: [{ outcomeId, virtualSeed }] }
   */
  app.post("/api/admin/outcomes/seeds", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { seeds } = req.body;

      if (!Array.isArray(seeds)) {
        return res.status(400).json({ message: "Seeds must be an array" });
      }

      for (const seed of seeds) {
        if (typeof seed.virtualSeed !== "number" || seed.virtualSeed < 0) {
          return res.status(400).json({ message: "Virtual seed must be a non-negative number" });
        }
        await storage.updateOutcomeSeed(seed.outcomeId, seed.virtualSeed);
      }

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to update seeds" });
    }
  });

  /**
   * POST /api/admin/markets/:id/outcomes/definitions
   * Update outcome labels and range definitions for a market
   * Body: { outcomes: [{ id, label?, code?, minGoals?, maxGoals?, minCards?, maxCards? }] }
   */
  app.post("/api/admin/markets/:id/outcomes/definitions", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const market = await storage.getMarket(id);
      if (!market) return res.status(404).json({ message: "Market not found" });

      const { outcomes } = req.body as { outcomes: Array<any> };
      if (!Array.isArray(outcomes)) {
        return res.status(400).json({ message: "outcomes must be an array" });
      }

      for (const upd of outcomes) {
        if (!upd.id) continue;
        await storage.updateOutcomeDefinition(upd.id, {
          label: upd.label,
          code: upd.code,
          minGoals: upd.minGoals,
          maxGoals: upd.maxGoals === '' ? null : upd.maxGoals,
          minCards: upd.minCards,
          maxCards: upd.maxCards === '' ? null : upd.maxCards,
          minCorners: upd.minCorners,
          maxCorners: upd.maxCorners === '' ? null : upd.maxCorners,
        } as any);
      }

      const updatedMarket = await storage.getMarket(id);
      res.json({ market: updatedMarket });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to update outcome definitions" });
    }
  });

  /**
   * POST /api/admin/markets/:id/outcomes/add
   * Add a new outcome to a market
   * Body: { label, virtualSeed?, code?, minGoals?, maxGoals?, minCards?, maxCards?, minCorners?, maxCorners? }
   */
  app.post("/api/admin/markets/:id/outcomes/add", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const payload = req.body || {};
      if (!payload.label) return res.status(400).json({ message: "label is required" });
      const created = await storage.addOutcome(id, payload);
      res.status(201).json({ outcome: created });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to add outcome" });
    }
  });

  /**
   * DELETE /api/admin/outcomes/:outcomeId
   * Remove an outcome (only when no bets exist for it)
   */
  app.delete("/api/admin/outcomes/:outcomeId", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { outcomeId } = req.params;
      await storage.deleteOutcome(outcomeId);
      res.json({ success: true });
    } catch (error: any) {
      const message = error.message || "Failed to delete outcome";
      const status = message.includes("bets") ? 400 : 500;
      res.status(status).json({ message });
    }
  });

  /**
   * POST /api/admin/markets/:id/visibility
   * Toggle a market visibility (hidden flag)
   * Body: { hidden: boolean }
   */
  app.post("/api/admin/markets/:id/visibility", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const { hidden } = req.body as { hidden: boolean };
      const market = await storage.getMarket(id);
      if (!market) return res.status(404).json({ message: "Market not found" });
      await storage.updateMarketVisibility(id, !!hidden);
      const updated = await storage.getMarket(id);
      res.json({ market: updated });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to update market visibility" });
    }
  });

  /**
   * POST /api/admin/reset
   * Reset match and bet data (keeps users and balances intact)
   */
  app.post("/api/admin/reset", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      await storage.resetMatchData();
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Failed to reset match data" });
    }
  });

  /**
   * POST /api/admin/settle
   * Settle the match and distribute payouts
   * Body: { homeGoals, awayGoals, fightOccurred, totalCards }
   */
  app.post("/api/admin/settle", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const { homeGoals, awayGoals, fightOccurred, totalCards, totalCorners, totalCornersMerlijn, opponentCoachEnteredField } = req.body;

      if (
        typeof homeGoals !== "number" ||
        typeof awayGoals !== "number" ||
        typeof fightOccurred !== "boolean" ||
        typeof totalCards !== "number" ||
        typeof totalCorners !== "number" ||
        typeof totalCornersMerlijn !== "number" ||
        typeof opponentCoachEnteredField !== "boolean"
      ) {
        return res.status(400).json({ message: "Invalid settlement data" });
      }

      // Update match with final results
      const match = await storage.updateMatch({
        homeGoals,
        awayGoals,
        fightOccurred,
        totalCards,
        totalCorners,
        totalCornersMerlijn,
        opponentCoachEnteredField,
      });

      if (!match) {
        return res.status(404).json({ message: "Match not found" });
      }

      const markets = await storage.getAllMarkets();
      // Update opponent coach market result for clear visibility and payouts
      const oppCoachMarket = markets.find((m) => m.type === "YES_NO" && (m.label || "").toLowerCase().includes("opponent coach enters field"));
      if (oppCoachMarket) {
        await storage.updateMarketResult(oppCoachMarket.id, { resultYesNo: opponentCoachEnteredField });
        // Ensure in-memory reference used later in settlement loop reflects the updated result
        (oppCoachMarket as any).resultYesNo = opponentCoachEnteredField;
      }
      const allBets = await storage.getAllBets();
      const allPayouts: { userId: string; betId: string; payout: number }[] = [];
      const marketsFinalOdds: Record<string, Record<string, number | null>> = {};

      // Settle each market
      for (const market of markets) {
        const marketBets = allBets.filter((b) => b.marketId === market.id);
        
        // Calculate final odds
        const finalOdds = calculateFinalOdds(market, marketBets);
        marketsFinalOdds[market.id] = finalOdds;

        // Calculate payouts
        const payouts = settleMarket(market, marketBets, match);
        allPayouts.push(...payouts);

        // Add payouts to user balances
        for (const payout of payouts) {
          const user = await storage.getUser(payout.userId);
          if (user) {
            await storage.updateUserBalance(user.id, user.balance + payout.payout);
          }
        }
        // Mark bets as won if they appear in payouts, lost otherwise
        const payoutByBetId: Record<string, number> = {};
        for (const p of payouts) {
          payoutByBetId[p.betId] = p.payout;
        }

        for (const b of marketBets) {
          if (payoutByBetId[b.id] !== undefined) {
            await storage.updateBet(b.id, { status: "won", payout: payoutByBetId[b.id] });
          } else {
            await storage.updateBet(b.id, { status: "lost", payout: 0 });
          }
        }
      }

      res.json({
        match,
        marketsFinalOdds,
        payouts: allPayouts,
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message || "Settlement failed" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
