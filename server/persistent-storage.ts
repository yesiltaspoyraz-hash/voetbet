import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type {
  User,
  Match,
  Market,
  Outcome,
  Bet,
  DepositRequest,
  Session,
} from "@shared/schema";
import type { IStorage } from "./storage";

interface Collections {
  users: Record<string, User>;
  sessions: Record<string, Session>;
  match: Match | null;
  markets: Record<string, Market>;
  bets: Record<string, Bet>;
  deposits: Record<string, DepositRequest>;
}

type CollectionKey = keyof Collections;

export class PersistentStorage implements IStorage {
  private dir: string;
  private data: Collections;
  private writeQueue: Promise<void> = Promise.resolve();
  private dirty: Set<CollectionKey> = new Set();
  private debounceTimer: NodeJS.Timeout | null = null;

  constructor(dir: string) {
    this.dir = dir;
    this.data = {
      users: {},
      sessions: {},
      match: null,
      markets: {},
      bets: {},
      deposits: {},
    };
  }

  async init() {
    await fs.mkdir(this.dir, { recursive: true });
    await this.loadAll();
    // If no users / markets present, seed initial data similar to MemStorage
    if (Object.keys(this.data.users).length === 0) {
      this.seedData();
      await this.flushAll();
    }
  }

  private fileFor(key: CollectionKey): string {
    return path.join(this.dir, `${key}.json`);
  }

  private async loadAll() {
    const keys: CollectionKey[] = ["users", "sessions", "match", "markets", "bets", "deposits"];
    for (const key of keys) {
      const file = this.fileFor(key);
      try {
        const raw = await fs.readFile(file, "utf8");
        const parsed = JSON.parse(raw);
        (this.data as any)[key] = parsed;
      } catch (err: any) {
        // Missing file is fine; leave defaults
        if (err.code !== "ENOENT") {
          console.error(`persistent-storage: failed to read ${file}`, err);
        }
      }
    }
  }

  private async writeCollection(key: CollectionKey) {
    const file = this.fileFor(key);
    const tmp = file + ".tmp";
    const payload = JSON.stringify((this.data as any)[key], null, 2);
    await fs.writeFile(tmp, payload, "utf8");
    await fs.rename(tmp, file);
  }

  private scheduleWrite(key: CollectionKey) {
    this.dirty.add(key);
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      const toWrite = Array.from(this.dirty);
      this.dirty.clear();
      this.writeQueue = this.writeQueue.then(async () => {
        for (const k of toWrite) {
          try {
            await this.writeCollection(k);
          } catch (e) {
            console.error(`persistent-storage: failed writing ${k}`, e);
          }
        }
      });
    }, 75); // small debounce batches rapid updates
  }

  private async flushAll() {
    const keys: CollectionKey[] = ["users", "sessions", "match", "markets", "bets", "deposits"];
    for (const k of keys) {
      await this.writeCollection(k);
    }
  }

  private seedData() {
    const adminId = randomUUID();
    const defaultAdminPassword = process.env.ADMIN_PASSWORD || "bunudahacklemeya";
    this.data.users[adminId] = {
      id: adminId,
      username: "admin",
      passwordHash: defaultAdminPassword,
      isAdmin: true,
      balance: 0,
    };

    const now = new Date();
    const lockTime = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
    const startTime = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    const matchId = randomUUID();
    this.data.match = {
      id: matchId,
      homeTeam: "Our FC",
      awayTeam: "Rivals FC",
      startTime,
      lockTime,
    };

    const addMarket = (m: Market) => {
      this.data.markets[m.id] = m;
    };

    // MATCH_RESULT
    const matchResultMarketId = randomUUID();
    addMarket({
      id: matchResultMarketId,
      matchId,
      type: "MATCH_RESULT",
      label: "Match Result",
      lockTime,
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: matchResultMarketId, label: "Home Win", virtualSeed: 50, code: "HOME" },
        { id: randomUUID(), marketId: matchResultMarketId, label: "Draw", virtualSeed: 30, code: "DRAW" },
        { id: randomUUID(), marketId: matchResultMarketId, label: "Away Win", virtualSeed: 40, code: "AWAY" },
      ],
    });

    // GOAL_RANGE
    const goalRangeMarketId = randomUUID();
    addMarket({
      id: goalRangeMarketId,
      matchId,
      type: "GOAL_RANGE",
      label: "Total Goals",
      lockTime,
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: goalRangeMarketId, label: "0-2 goals", virtualSeed: 30, minGoals: 0, maxGoals: 2 },
        { id: randomUUID(), marketId: goalRangeMarketId, label: "3-4 goals", virtualSeed: 40, minGoals: 3, maxGoals: 4 },
        { id: randomUUID(), marketId: goalRangeMarketId, label: "5-6 goals", virtualSeed: 25, minGoals: 5, maxGoals: 6 },
        { id: randomUUID(), marketId: goalRangeMarketId, label: "7+ goals", virtualSeed: 15, minGoals: 7, maxGoals: null },
      ],
    });

    // FIGHT YES/NO
    const fightMarketId = randomUUID();
    addMarket({
      id: fightMarketId,
      matchId,
      type: "FIGHT",
      label: "Fight Occurrence",
      lockTime,
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: fightMarketId, label: "Fight - Yes", virtualSeed: 20, code: "YES" },
        { id: randomUUID(), marketId: fightMarketId, label: "Fight - No", virtualSeed: 80, code: "NO" },
      ],
    });

    // CARD_RANGE
    const cardRangeMarketId = randomUUID();
    addMarket({
      id: cardRangeMarketId,
      matchId,
      type: "CARD_RANGE",
      label: "Total Cards",
      lockTime,
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: cardRangeMarketId, label: "0 cards", virtualSeed: 15, minCards: 0, maxCards: 0 },
        { id: randomUUID(), marketId: cardRangeMarketId, label: "1 card", virtualSeed: 25, minCards: 1, maxCards: 1 },
        { id: randomUUID(), marketId: cardRangeMarketId, label: "2 cards", virtualSeed: 35, minCards: 2, maxCards: 2 },
        { id: randomUUID(), marketId: cardRangeMarketId, label: "3+ cards", virtualSeed: 40, minCards: 3, maxCards: null },
      ],
    });

    // CORNER_RANGE
    const cornerRangeMarketId = randomUUID();
    addMarket({
      id: cornerRangeMarketId,
      matchId,
      type: "CORNER_RANGE",
      label: "Total Corners",
      lockTime,
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: cornerRangeMarketId, label: "0-3 corners", virtualSeed: 20, minCorners: 0, maxCorners: 3 },
        { id: randomUUID(), marketId: cornerRangeMarketId, label: "4-6 corners", virtualSeed: 30, minCorners: 4, maxCorners: 6 },
        { id: randomUUID(), marketId: cornerRangeMarketId, label: "7-9 corners", virtualSeed: 30, minCorners: 7, maxCorners: 9 },
        { id: randomUUID(), marketId: cornerRangeMarketId, label: "10+ corners", virtualSeed: 20, minCorners: 10, maxCorners: null },
      ],
    });

    // Opponent Coach Enters Field YES/NO
    const oppCoachMarketId = randomUUID();
    addMarket({
      id: oppCoachMarketId,
      matchId,
      type: "YES_NO",
      label: "Opponent Coach Enters Field",
      lockTime,
      hidden: false,
      outcomes: [
        { id: randomUUID(), marketId: oppCoachMarketId, label: "Yes", virtualSeed: 20, code: "YES" },
        { id: randomUUID(), marketId: oppCoachMarketId, label: "No", virtualSeed: 80, code: "NO" },
      ],
    });
  }

  // Users
  async getUser(id: string): Promise<User | undefined> {
    return this.data.users[id];
  }
  async getUserByUsername(username: string): Promise<User | undefined> {
    return Object.values(this.data.users).find((u) => u.username === username);
  }
  async createUser(username: string, password: string): Promise<User> {
    if (Object.values(this.data.users).some((u) => u.username === username)) {
      throw new Error("Username already exists");
    }
    const id = randomUUID();
    const user: User = { id, username, passwordHash: password, isAdmin: false, balance: 0 };
    this.data.users[id] = user;
    this.scheduleWrite("users");
    return user;
  }
  async updateUserBalance(userId: string, newBalance: number): Promise<User | undefined> {
    const u = this.data.users[userId];
    if (!u) return undefined;
    u.balance = newBalance;
    this.scheduleWrite("users");
    return u;
  }
  async getAllUsers(): Promise<User[]> {
    return Object.values(this.data.users);
  }

  // Sessions
  async createSession(userId: string): Promise<Session> {
    const token = randomUUID();
    const session: Session = { token, userId };
    this.data.sessions[token] = session;
    this.scheduleWrite("sessions");
    return session;
  }
  async getSession(token: string): Promise<Session | undefined> {
    return this.data.sessions[token];
  }
  async deleteSession(token: string): Promise<void> {
    delete this.data.sessions[token];
    this.scheduleWrite("sessions");
  }

  // Match
  async getMatch(): Promise<Match | null> {
    return this.data.match;
  }
  async updateMatch(updates: Partial<Match>): Promise<Match | null> {
    if (this.data.match) {
      this.data.match = { ...this.data.match, ...updates };
    } else {
      const id = randomUUID();
      this.data.match = {
        id,
        homeTeam: (updates.homeTeam as string) || "",
        awayTeam: (updates.awayTeam as string) || "",
        startTime: (updates.startTime as string) || new Date().toISOString(),
        lockTime: (updates.lockTime as string) || new Date().toISOString(),
        homeGoals: updates.homeGoals,
        awayGoals: updates.awayGoals,
        fightOccurred: updates.fightOccurred,
        totalCards: updates.totalCards,
        totalCorners: (updates as any).totalCorners,
        totalCornersMerlijn: (updates as any).totalCornersMerlijn,
        opponentCoachEnteredField: (updates as any).opponentCoachEnteredField,
      } as Match;
    }
    this.scheduleWrite("match");
    return this.data.match;
  }

  // Markets & Outcomes
  async getAllMarkets(): Promise<Market[]> {
    return Object.values(this.data.markets);
  }
  async getMarket(marketId: string): Promise<Market | undefined> {
    return this.data.markets[marketId];
  }
  async updateOutcomeSeed(outcomeId: string, virtualSeed: number): Promise<void> {
    for (const market of Object.values(this.data.markets)) {
      const outcome = market.outcomes.find((o) => o.id === outcomeId);
      if (outcome) {
        outcome.virtualSeed = virtualSeed;
        this.scheduleWrite("markets");
        break;
      }
    }
  }
  async updateOutcomeDefinition(outcomeId: string, updates: Partial<Outcome>): Promise<void> {
    for (const market of Object.values(this.data.markets)) {
      const idx = market.outcomes.findIndex((o) => o.id === outcomeId);
      if (idx !== -1) {
        const existing = market.outcomes[idx];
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
        this.scheduleWrite("markets");
        break;
      }
    }
  }
  async updateMarketResult(marketId: string, updates: Partial<Market>): Promise<Market | undefined> {
    const market = this.data.markets[marketId];
    if (!market) return undefined;
    const updated: Market = {
      ...market,
      resultYesNo: updates.resultYesNo !== undefined ? updates.resultYesNo : market.resultYesNo,
      resultNumber: updates.resultNumber !== undefined ? updates.resultNumber : market.resultNumber,
    } as Market;
    this.data.markets[marketId] = updated;
    this.scheduleWrite("markets");
    return updated;
  }
  async updateMarketVisibility(marketId: string, hidden: boolean): Promise<void> {
    const m = this.data.markets[marketId];
    if (m) {
      (m as any).hidden = hidden;
      this.scheduleWrite("markets");
    }
  }

  async addOutcome(marketId: string, outcome: Partial<Outcome> & { label: string; virtualSeed?: number }): Promise<Outcome> {
    const market = this.data.markets[marketId];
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
    this.scheduleWrite("markets");
    return newOutcome;
  }

  async deleteOutcome(outcomeId: string): Promise<void> {
    const hasBets = Object.values(this.data.bets).some((b) => b.outcomeId === outcomeId);
    if (hasBets) throw new Error("Cannot delete outcome with existing bets");
    for (const market of Object.values(this.data.markets)) {
      const idx = market.outcomes.findIndex((o) => o.id === outcomeId);
      if (idx !== -1) {
        market.outcomes.splice(idx, 1);
        this.scheduleWrite("markets");
        break;
      }
    }
  }

  // Bets
  async createBet(betData: Omit<Bet, "id" | "createdAt">): Promise<Bet> {
    const id = randomUUID();
    const bet: Bet = { ...betData, id, status: "pending", payout: 0, createdAt: new Date().toISOString() };
    this.data.bets[id] = bet;
    this.scheduleWrite("bets");
    return bet;
  }
  async getBetsByMarket(marketId: string): Promise<Bet[]> {
    return Object.values(this.data.bets).filter((b) => b.marketId === marketId);
  }
  async getBetsByUser(userId: string): Promise<Bet[]> {
    return Object.values(this.data.bets).filter((b) => b.userId === userId);
  }
  async getAllBets(): Promise<Bet[]> {
    return Object.values(this.data.bets);
  }
  async updateBet(id: string, updates: Partial<Bet>): Promise<Bet | undefined> {
    const b = this.data.bets[id];
    if (!b) return undefined;
    const updated = { ...b, ...updates } as Bet;
    this.data.bets[id] = updated;
    this.scheduleWrite("bets");
    return updated;
  }

  // Deposits
  async createDeposit(depositData: Omit<DepositRequest, "id" | "createdAt" | "status">): Promise<DepositRequest> {
    const id = randomUUID();
    const dep: DepositRequest = { ...depositData, id, status: "pending", createdAt: new Date().toISOString() } as DepositRequest;
    this.data.deposits[id] = dep;
    this.scheduleWrite("deposits");
    return dep;
  }
  async getAllDeposits(): Promise<DepositRequest[]> {
    return Object.values(this.data.deposits);
  }
  async getDepositById(id: string): Promise<DepositRequest | undefined> {
    return this.data.deposits[id];
  }
  async updateDepositStatus(id: string, status: "pending" | "approved" | "rejected"): Promise<DepositRequest | undefined> {
    const dep = this.data.deposits[id];
    if (!dep) return undefined;
    dep.status = status;
    this.scheduleWrite("deposits");
    return dep;
  }

  async deleteUser(userId: string): Promise<void> {
    // Cascade delete: remove bets, deposits, sessions, and the user
    for (const betId of Object.keys(this.data.bets)) {
      if (this.data.bets[betId].userId === userId) delete this.data.bets[betId];
    }
    for (const depId of Object.keys(this.data.deposits)) {
      if (this.data.deposits[depId].userId === userId) delete this.data.deposits[depId];
    }

    // Remove sessions
    for (const token of Object.keys(this.data.sessions)) {
      if (this.data.sessions[token].userId === userId) delete this.data.sessions[token];
    }

    delete this.data.users[userId];
    this.scheduleWrite("users");
    this.scheduleWrite("sessions");
    this.scheduleWrite("bets");
    this.scheduleWrite("deposits");
  }

  async clearBets(): Promise<void> {
    this.data.bets = {};
    this.scheduleWrite("bets");
  }

  async clearDeposits(): Promise<void> {
    this.data.deposits = {};
    this.scheduleWrite("deposits");
  }

  async resetMatchData(): Promise<void> {
    // Clear match & markets, preserve bets & deposits
    this.data.match = null;
    this.data.markets = {};
    this.seedData(); // reseed match & markets only
    this.scheduleWrite("match");
    this.scheduleWrite("markets");
  }
}
