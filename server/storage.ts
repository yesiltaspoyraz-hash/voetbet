import { randomUUID } from "crypto";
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

  // Match
  getMatch(): Promise<Match | null>;
  updateMatch(updates: Partial<Match>): Promise<Match | null>;

  // Markets & Outcomes
  getAllMarkets(): Promise<Market[]>;
  getMarket(marketId: string): Promise<Market | undefined>;
  updateOutcomeSeed(outcomeId: string, virtualSeed: number): Promise<void>;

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

  async resetMatchData(): Promise<void> {
    // Clear match, bets and deposits, then reseed a default match and markets
    this.match = null;
    this.markets.clear();
    this.bets.clear();
    this.deposits.clear();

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
      outcomes: [
        { id: randomUUID(), marketId: fightMarketId, label: "Fight - Yes", virtualSeed: 20, code: "YES" },
        { id: randomUUID(), marketId: fightMarketId, label: "Fight - No", virtualSeed: 80, code: "NO" },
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

export const storage = new MemStorage();
