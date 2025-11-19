import { randomUUID } from "crypto";
import { existsSync } from "fs";
import { PersistentStorage } from "./persistent-storage";
import type {
  User,
  PublicUser,
  Match,
  Market,
  Outcome,
  Bet,
  DepositRequest,
  Session,
} from "@shared/schema";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(username: string, password: string): Promise<User>;
  updateUserBalance(userId: string, newBalance: number): Promise<User | undefined>;
  getAllUsers(): Promise<User[]>;

  // Sessions
  createSession(userId: string): Promise<Session>;
  getSession(token: string): Promise<Session | undefined>;
  deleteSession(token: string): Promise<void>;

  deleteUser(userId: string): Promise<void>;
  clearBets(): Promise<void>;
  clearDeposits(): Promise<void>;

  // Match
  getMatch(): Promise<Match | null>;
  updateMatch(updates: Partial<Match>): Promise<Match | null>;

  // Markets & Outcomes
  getAllMarkets(): Promise<Market[]>;
  getMarket(marketId: string): Promise<Market | undefined>;
  updateOutcomeSeed(outcomeId: string, virtualSeed: number): Promise<void>;
  updateOutcomeDefinition(outcomeId: string, updates: Partial<Outcome>): Promise<void>;
  updateMarketResult(marketId: string, updates: Partial<Market>): Promise<Market | undefined>;
  updateMarketVisibility(marketId: string, hidden: boolean): Promise<void>;

  // Outcome management
  addOutcome(marketId: string, outcome: Partial<Outcome> & { label: string; virtualSeed?: number }): Promise<Outcome>;
  deleteOutcome(outcomeId: string): Promise<void>;

  // Bets
  createBet(bet: Omit<Bet, "id" | "createdAt">): Promise<Bet>;
  getBetsByMarket(marketId: string): Promise<Bet[]>;
  getBetsByUser(userId: string): Promise<Bet[]>;
  getAllBets(): Promise<Bet[]>;

  // Deposits
  createDeposit(deposit: Omit<DepositRequest, "id" | "createdAt" | "status">): Promise<DepositRequest>;
  getAllDeposits(): Promise<DepositRequest[]>;
  getDepositById(id: string): Promise<DepositRequest | undefined>;
  updateDepositStatus(id: string, status: "pending" | "approved" | "rejected"): Promise<DepositRequest | undefined>;
  // Reset match data (clear match, markets, bets, deposits)
  resetMatchData(): Promise<void>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private sessions: Map<string, Session>;
  private match: Match | null = null;
  private markets: Map<string, Market>;
  private bets: Map<string, Bet>;
  private deposits: Map<string, DepositRequest>;

  constructor() {
    this.users = new Map();
    this.sessions = new Map();
    this.markets = new Map();
    this.bets = new Map();
    this.deposits = new Map();

    // Seed initial data
    this.seedData();
  }

  private seedData() {
    // Create admin user
    const adminId = randomUUID();
    const defaultAdminPassword = process.env.ADMIN_PASSWORD || "bunudahacklemeya";
    const adminUser: User = {
      id: adminId,
      username: "admin",
      passwordHash: defaultAdminPassword, // TODO: Use bcrypt in production; configured via ADMIN_PASSWORD
      isAdmin: true,
      balance: 0,
    };
    this.users.set(adminId, adminUser);

    // Create default match (30 minutes from now for lock, 1 hour for start)
    const now = new Date();
    const lockTime = new Date(now.getTime() + 30 * 60 * 1000);
    const startTime = new Date(now.getTime() + 60 * 60 * 1000);

    const matchId = randomUUID();
    this.match = {
      id: matchId,
      homeTeam: "Our FC",
      awayTeam: "Rivals FC",
      startTime: startTime.toISOString(),
      lockTime: lockTime.toISOString(),
    };

    // Create markets for the match
    // 1. Match Result
    const matchResultMarketId = randomUUID();
    const matchResultMarket: Market = {
      id: matchResultMarketId,
      matchId,
      type: "MATCH_RESULT",
      label: "Match Result",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        {
          id: randomUUID(),
          marketId: matchResultMarketId,
          label: "Home Win",
          virtualSeed: 50,
          code: "HOME",
        },
        {
          id: randomUUID(),
          marketId: matchResultMarketId,
          label: "Draw",
          virtualSeed: 30,
          code: "DRAW",
        },
        {
          id: randomUUID(),
          marketId: matchResultMarketId,
          label: "Away Win",
          virtualSeed: 40,
          code: "AWAY",
        },
      ],
    };
    this.markets.set(matchResultMarketId, matchResultMarket);

    // 2. Goal Range
    const goalRangeMarketId = randomUUID();
    const goalRangeMarket: Market = {
      id: goalRangeMarketId,
      matchId,
      type: "GOAL_RANGE",
      label: "Total Goals",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        {
          id: randomUUID(),
          marketId: goalRangeMarketId,
          label: "0-2 goals",
          virtualSeed: 30,
          minGoals: 0,
          maxGoals: 2,
        },
        {
          id: randomUUID(),
          marketId: goalRangeMarketId,
          label: "3-4 goals",
          virtualSeed: 40,
          minGoals: 3,
          maxGoals: 4,
        },
        {
          id: randomUUID(),
          marketId: goalRangeMarketId,
          label: "5-6 goals",
          virtualSeed: 25,
          minGoals: 5,
          maxGoals: 6,
        },
        {
          id: randomUUID(),
          marketId: goalRangeMarketId,
          label: "7+ goals",
          virtualSeed: 15,
          minGoals: 7,
          maxGoals: null,
        },
      ],
    };
    this.markets.set(goalRangeMarketId, goalRangeMarket);

    // 3. Fight
    const fightMarketId = randomUUID();
    const fightMarket: Market = {
      id: fightMarketId,
      matchId,
      type: "FIGHT",
      label: "Fight Occurrence",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        {
          id: randomUUID(),
          marketId: fightMarketId,
          label: "Fight - Yes",
          virtualSeed: 20,
          code: "YES",
        },
        {
          id: randomUUID(),
          marketId: fightMarketId,
          label: "Fight - No",
          virtualSeed: 80,
          code: "NO",
        },
      ],
    };
    this.markets.set(fightMarketId, fightMarket);

    // 4. Card Range
    const cardRangeMarketId = randomUUID();
    const cardRangeMarket: Market = {
      id: cardRangeMarketId,
      matchId,
      type: "CARD_RANGE",
      label: "Total Cards",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        {
          id: randomUUID(),
          marketId: cardRangeMarketId,
          label: "0 cards",
          virtualSeed: 15,
          minCards: 0,
          maxCards: 0,
        },
        {
          id: randomUUID(),
          marketId: cardRangeMarketId,
          label: "1 card",
          virtualSeed: 25,
          minCards: 1,
          maxCards: 1,
        },
        {
          id: randomUUID(),
          marketId: cardRangeMarketId,
          label: "2 cards",
          virtualSeed: 35,
          minCards: 2,
          maxCards: 2,
        },
        {
          id: randomUUID(),
          marketId: cardRangeMarketId,
          label: "3+ cards",
          virtualSeed: 40,
          minCards: 3,
          maxCards: null,
        },
      ],
    };
    this.markets.set(cardRangeMarketId, cardRangeMarket);

    // 5. Total Corners (Corner Range)
    const cornerRangeMarketId = randomUUID();
    const cornerRangeMarket: Market = {
      id: cornerRangeMarketId,
      matchId,
      type: "CORNER_RANGE",
      label: "Total Corners",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: cornerRangeMarketId, label: "0-3 corners", virtualSeed: 20, minCorners: 0, maxCorners: 3 },
        { id: randomUUID(), marketId: cornerRangeMarketId, label: "4-6 corners", virtualSeed: 30, minCorners: 4, maxCorners: 6 },
        { id: randomUUID(), marketId: cornerRangeMarketId, label: "7-9 corners", virtualSeed: 30, minCorners: 7, maxCorners: 9 },
        { id: randomUUID(), marketId: cornerRangeMarketId, label: "10+ corners", virtualSeed: 20, minCorners: 10, maxCorners: null },
      ],
    };
    this.markets.set(cornerRangeMarketId, cornerRangeMarket);

    // 6. Opponent Coach Enters Field (Yes/No)
    const oppCoachMarketId = randomUUID();
    const oppCoachMarket: Market = {
      id: oppCoachMarketId,
      matchId,
      type: "YES_NO",
      label: "Opponent Coach Enters Field",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: oppCoachMarketId, label: "Yes", virtualSeed: 20, code: "YES" },
        { id: randomUUID(), marketId: oppCoachMarketId, label: "No", virtualSeed: 80, code: "NO" },
      ],
    };
    this.markets.set(oppCoachMarketId, oppCoachMarket);
  }

  // Users
  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserById(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find((u) => u.username === username);
  }

  async createUser(username: string, password: string): Promise<User> {
    const existing = await this.getUserByUsername(username);
    if (existing) {
      throw new Error("Username already exists");
    }

    const id = randomUUID();
    const user: User = {
      id,
      username,
      passwordHash: password, // TODO: Use bcrypt
      isAdmin: false,
      balance: 0,
    };
    this.users.set(id, user);
    return user;
  }

  async updateUserBalance(userId: string, newBalance: number): Promise<User | undefined> {
    const user = this.users.get(userId);
    if (user) {
      user.balance = newBalance;
      this.users.set(userId, user);
    }
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return Array.from(this.users.values());
  }

  // Sessions
  async createSession(userId: string): Promise<Session> {
    const token = randomUUID();
    const session: Session = { token, userId };
    this.sessions.set(token, session);
    return session;
  }

  async getSession(token: string): Promise<Session | undefined> {
    return this.sessions.get(token);
  }

  async deleteSession(token: string): Promise<void> {
    this.sessions.delete(token);
  }

  // Match
  async getMatch(): Promise<Match | null> {
    return this.match;
  }

  async updateMatch(updates: Partial<Match>): Promise<Match | null> {
    if (this.match) {
      this.match = { ...this.match, ...updates };
      console.log("storage: updated existing match", this.match);
      return this.match;
    }

    // If no match exists, create a new one with provided fields
    const id = randomUUID();
    const newMatch: Match = {
      id,
      homeTeam: (updates.homeTeam as string) || "",
      awayTeam: (updates.awayTeam as string) || "",
      startTime: (updates.startTime as string) || new Date().toISOString(),
      lockTime: (updates.lockTime as string) || new Date().toISOString(),
      homeGoals: updates.homeGoals,
      awayGoals: updates.awayGoals,
      fightOccurred: updates.fightOccurred,
      totalCards: updates.totalCards,
    };

    this.match = newMatch;
    console.log("storage: created new match", this.match);
    return this.match;
  }

  // Markets & Outcomes
  async getAllMarkets(): Promise<Market[]> {
    return Array.from(this.markets.values());
  }

  async getMarket(marketId: string): Promise<Market | undefined> {
    return this.markets.get(marketId);
  }

  async updateOutcomeSeed(outcomeId: string, virtualSeed: number): Promise<void> {
    for (const market of Array.from(this.markets.values())) {
      const outcome = market.outcomes.find((o: Outcome) => o.id === outcomeId);
      if (outcome) {
        outcome.virtualSeed = virtualSeed;
        break;
      }
    }
  }

  async updateOutcomeDefinition(outcomeId: string, updates: Partial<Outcome>): Promise<void> {
    for (const market of Array.from(this.markets.values())) {
      const idx = market.outcomes.findIndex((o: Outcome) => o.id === outcomeId);
      if (idx !== -1) {
        const existing = market.outcomes[idx];
        // Preserve id and marketId, apply partial updates
        market.outcomes[idx] = {
          ...existing,
          label: updates.label ?? existing.label,
          code: updates.code ?? existing.code,
          minGoals: updates.minGoals !== undefined ? updates.minGoals : existing.minGoals,
          maxGoals: updates.maxGoals !== undefined ? updates.maxGoals : existing.maxGoals,
          minCards: updates.minCards !== undefined ? updates.minCards : existing.minCards,
          maxCards: updates.maxCards !== undefined ? updates.maxCards : existing.maxCards,
          minCorners: (updates as any).minCorners !== undefined ? (updates as any).minCorners : (existing as any).minCorners,
          maxCorners: (updates as any).maxCorners !== undefined ? (updates as any).maxCorners : (existing as any).maxCorners,
        } as Outcome;
        break;
      }
    }
  }

  async addOutcome(marketId: string, outcome: Partial<Outcome> & { label: string; virtualSeed?: number }): Promise<Outcome> {
    const market = this.markets.get(marketId);
    if (!market) throw new Error("Market not found");
    const newOutcome: Outcome = {
      id: randomUUID(),
      marketId,
      label: outcome.label,
      virtualSeed: outcome.virtualSeed ?? 0,
      code: outcome.code,
      minGoals: outcome.minGoals as any,
      maxGoals: outcome.maxGoals as any,
      minCards: (outcome as any).minCards,
      maxCards: (outcome as any).maxCards,
      ...(outcome as any).minCorners !== undefined ? { minCorners: (outcome as any).minCorners } : {},
      ...(outcome as any).maxCorners !== undefined ? { maxCorners: (outcome as any).maxCorners } : {},
    } as Outcome;
    market.outcomes.push(newOutcome);
    this.markets.set(marketId, market);
    return newOutcome;
  }

  async deleteOutcome(outcomeId: string): Promise<void> {
    // Prevent deletion if any bet references this outcome
    const hasBets = Array.from(this.bets.values()).some((b) => b.outcomeId === outcomeId);
    if (hasBets) throw new Error("Cannot delete outcome with existing bets");
    for (const market of this.markets.values()) {
      const idx = market.outcomes.findIndex((o) => o.id === outcomeId);
      if (idx !== -1) {
        market.outcomes.splice(idx, 1);
        break;
      }
    }
  }

  async updateMarketResult(marketId: string, updates: Partial<Market>): Promise<Market | undefined> {
    const market = this.markets.get(marketId);
    if (!market) return undefined;
    const updated: Market = {
      ...market,
      resultYesNo: updates.resultYesNo !== undefined ? updates.resultYesNo : market.resultYesNo,
      resultNumber: updates.resultNumber !== undefined ? updates.resultNumber : market.resultNumber,
    } as Market;
    this.markets.set(marketId, updated);
    return updated;
  }

  async updateMarketVisibility(marketId: string, hidden: boolean): Promise<void> {
    const market = this.markets.get(marketId);
    if (market) {
      (market as any).hidden = hidden;
      this.markets.set(marketId, market);
    }
  }

  // Bets
  async createBet(betData: Omit<Bet, "id" | "createdAt">): Promise<Bet> {
    const id = randomUUID();
    const bet: Bet = {
      ...betData,
      id,
      status: "pending",
      payout: 0,
      createdAt: new Date().toISOString(),
    };
    this.bets.set(id, bet);
    return bet;
  }

  async getBetById(id: string): Promise<Bet | undefined> {
    return this.bets.get(id);
  }

  async updateBet(id: string, updates: Partial<Bet>): Promise<Bet | undefined> {
    const bet = this.bets.get(id);
    if (!bet) return undefined;
    const updated = { ...bet, ...updates } as Bet;
    this.bets.set(id, updated);
    return updated;
  }

  async getBetsByMarket(marketId: string): Promise<Bet[]> {
    return Array.from(this.bets.values()).filter((b) => b.marketId === marketId);
  }

  async getBetsByUser(userId: string): Promise<Bet[]> {
    return Array.from(this.bets.values()).filter((b) => b.userId === userId);
  }

  async getAllBets(): Promise<Bet[]> {
    return Array.from(this.bets.values());
  }

  // Deposits
  async createDeposit(
    depositData: Omit<DepositRequest, "id" | "createdAt" | "status">
  ): Promise<DepositRequest> {
    const id = randomUUID();
    const deposit: DepositRequest = {
      ...depositData,
      id,
      status: "pending",
      createdAt: new Date().toISOString(),
    } as DepositRequest;
    this.deposits.set(id, deposit);
    return deposit;
  }

  async getAllDeposits(): Promise<DepositRequest[]> {
    return Array.from(this.deposits.values());
  }

  async getDepositById(id: string): Promise<DepositRequest | undefined> {
    return this.deposits.get(id);
  }

  async updateDepositStatus(id: string, status: "pending" | "approved" | "rejected"): Promise<DepositRequest | undefined> {
    const dep = this.deposits.get(id);
    if (!dep) return undefined;
    dep.status = status;
    this.deposits.set(id, dep);
    return dep;
  }

  async deleteUser(userId: string): Promise<void> {
    // Cascade delete: remove bets, deposits, sessions, and the user
    for (const [betId, bet] of Array.from(this.bets.entries())) {
      if (bet.userId === userId) this.bets.delete(betId);
    }
    for (const [depId, dep] of Array.from(this.deposits.entries())) {
      if (dep.userId === userId) this.deposits.delete(depId);
    }

    // Remove sessions
    for (const token of Array.from(this.sessions.keys())) {
      if (this.sessions.get(token)?.userId === userId) this.sessions.delete(token);
    }

    this.users.delete(userId);
  }

  async clearBets(): Promise<void> {
    this.bets.clear();
  }

  async clearDeposits(): Promise<void> {
    this.deposits.clear();
  }

  async resetMatchData(): Promise<void> {
    // Clear only match and markets, preserve bets and deposits history
    this.match = null;
    this.markets.clear();

    // Reseed a default match and markets so admin UI has editable fields
    const now = new Date();
    const lockTime = new Date(now.getTime() + 30 * 60 * 1000);
    const startTime = new Date(now.getTime() + 60 * 60 * 1000);

    const matchId = randomUUID();
    this.match = {
      id: matchId,
      homeTeam: "Our FC",
      awayTeam: "Rivals FC",
      startTime: startTime.toISOString(),
      lockTime: lockTime.toISOString(),
    };

    // 1. Match Result
    const matchResultMarketId = randomUUID();
    const matchResultMarket: Market = {
      id: matchResultMarketId,
      matchId,
      type: "MATCH_RESULT",
      label: "Match Result",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: matchResultMarketId, label: "Home Win", virtualSeed: 50, code: "HOME" },
        { id: randomUUID(), marketId: matchResultMarketId, label: "Draw", virtualSeed: 30, code: "DRAW" },
        { id: randomUUID(), marketId: matchResultMarketId, label: "Away Win", virtualSeed: 40, code: "AWAY" },
      ],
    };
    this.markets.set(matchResultMarketId, matchResultMarket);

    // 2. Goal Range
    const goalRangeMarketId = randomUUID();
    const goalRangeMarket: Market = {
      id: goalRangeMarketId,
      matchId,
      type: "GOAL_RANGE",
      label: "Total Goals",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: goalRangeMarketId, label: "0-2 goals", virtualSeed: 30, minGoals: 0, maxGoals: 2 },
        { id: randomUUID(), marketId: goalRangeMarketId, label: "3-4 goals", virtualSeed: 40, minGoals: 3, maxGoals: 4 },
        { id: randomUUID(), marketId: goalRangeMarketId, label: "5-6 goals", virtualSeed: 25, minGoals: 5, maxGoals: 6 },
        { id: randomUUID(), marketId: goalRangeMarketId, label: "7+ goals", virtualSeed: 15, minGoals: 7, maxGoals: null },
      ],
    };
    this.markets.set(goalRangeMarketId, goalRangeMarket);

    // 3. Fight
    const fightMarketId = randomUUID();
    const fightMarket: Market = {
      id: fightMarketId,
      matchId,
      type: "FIGHT",
      label: "Fight Occurrence",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: fightMarketId, label: "Fight - Yes", virtualSeed: 20, code: "YES" },
        { id: randomUUID(), marketId: fightMarketId, label: "Fight - No", virtualSeed: 80, code: "NO" },
      ],
    };
    this.markets.set(fightMarketId, fightMarket);

    // 4. Card Range
        // 5. Total Corners (Corner Range)
        const cornerRangeMarketId = randomUUID();
        const cornerRangeMarket: Market = {
          id: cornerRangeMarketId,
          matchId,
          type: "CORNER_RANGE",
          label: "Total Corners",
          lockTime: lockTime.toISOString(),
          outcomes: [
            { id: randomUUID(), marketId: cornerRangeMarketId, label: "0-3 corners", virtualSeed: 20, minCorners: 0, maxCorners: 3 },
            { id: randomUUID(), marketId: cornerRangeMarketId, label: "4-6 corners", virtualSeed: 30, minCorners: 4, maxCorners: 6 },
            { id: randomUUID(), marketId: cornerRangeMarketId, label: "7-9 corners", virtualSeed: 30, minCorners: 7, maxCorners: 9 },
            { id: randomUUID(), marketId: cornerRangeMarketId, label: "10+ corners", virtualSeed: 20, minCorners: 10, maxCorners: null },
          ],
        } as any;
        this.markets.set(cornerRangeMarketId, cornerRangeMarket);

        // 6. Opponent Coach Enters Field (Yes/No)
        const oppCoachMarketId = randomUUID();
        const oppCoachMarket: Market = {
          id: oppCoachMarketId,
          matchId,
          type: "YES_NO",
          label: "Opponent Coach Enters Field",
          lockTime: lockTime.toISOString(),
          outcomes: [
            { id: randomUUID(), marketId: oppCoachMarketId, label: "Yes", virtualSeed: 20, code: "YES" },
            { id: randomUUID(), marketId: oppCoachMarketId, label: "No", virtualSeed: 80, code: "NO" },
          ],
        } as any;
        this.markets.set(oppCoachMarketId, oppCoachMarket);
    const cardRangeMarketId = randomUUID();
    const cardRangeMarket: Market = {
      id: cardRangeMarketId,
      matchId,
      type: "CARD_RANGE",
      label: "Total Cards",
      lockTime: lockTime.toISOString(),
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: cardRangeMarketId, label: "0 cards", virtualSeed: 15, minCards: 0, maxCards: 0 },
        { id: randomUUID(), marketId: cardRangeMarketId, label: "1 card", virtualSeed: 25, minCards: 1, maxCards: 1 },
        { id: randomUUID(), marketId: cardRangeMarketId, label: "2 cards", virtualSeed: 35, minCards: 2, maxCards: 2 },
        { id: randomUUID(), marketId: cardRangeMarketId, label: "3+ cards", virtualSeed: 40, minCards: 3, maxCards: null },
      ],
    };
    this.markets.set(cardRangeMarketId, cardRangeMarket);
  }
}

// Decide storage mode at import time. If DATA_DIR env var is set use persistent storage.
let storageInstance: IStorage;
const dataDir = process.env.DATA_DIR;
if (dataDir) {
  try {
    const persistent = new PersistentStorage(dataDir);
    // init is async; we will kick it off and block until ready here for simplicity
    // (module top-level await not available in CJS; we simulate by throwing if not ready).
    // Instead export a proxy that waits lazily. Simpler: synchronous init check and then async call.
    // We'll perform init immediately; any route calls after server startup will have awaited.
    // Server index imports this module before starting to accept traffic.
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    (async () => {
      await persistent.init();
    })();
    storageInstance = persistent as unknown as IStorage;
    console.log(`storage: using persistent mode at ${dataDir}`);
  } catch (e) {
    console.error("storage: failed to initialize persistent storage, falling back to memory", e);
    storageInstance = new MemStorage();
  }
} else {
  storageInstance = new MemStorage();
  console.log("storage: using in-memory mode");
}

export const storage = storageInstance;
export const storageMode = dataDir ? "persistent" : "memory";
