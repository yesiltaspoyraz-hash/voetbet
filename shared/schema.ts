import { z } from "zod";

// User schema
export const userSchema = z.object({
  id: z.string(),
  username: z.string(),
  passwordHash: z.string(),
  isAdmin: z.boolean(),
  balance: z.number(),
});

export const insertUserSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters"),
  password: z.string().min(4, "Password must be at least 4 characters"),
});

export const publicUserSchema = userSchema.omit({ passwordHash: true });

export type User = z.infer<typeof userSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;

// Match schema
export const matchSchema = z.object({
  id: z.string(),
  homeTeam: z.string(),
  awayTeam: z.string(),
  startTime: z.string(),
  lockTime: z.string(),
  homeGoals: z.number().optional(),
  awayGoals: z.number().optional(),
  fightOccurred: z.boolean().optional(),
  totalCards: z.number().optional(),
  totalCorners: z.number().optional(),
  totalCornersMerlijn: z.number().optional(),
  opponentCoachEnteredField: z.boolean().optional(),
});

export type Match = z.infer<typeof matchSchema>;

// Market & Outcome schemas
export const marketTypeSchema = z.enum(["MATCH_RESULT", "GOAL_RANGE", "FIGHT", "CARD_RANGE", "YES_NO", "NUMERIC", "CORNER_RANGE"]);
export type MarketType = z.infer<typeof marketTypeSchema>;

export const outcomeCodeSchema = z.enum(["HOME", "DRAW", "AWAY", "YES", "NO"]);
export type OutcomeCode = z.infer<typeof outcomeCodeSchema>;

export const outcomeSchema = z.object({
  id: z.string(),
  marketId: z.string(),
  label: z.string(),
  virtualSeed: z.number(),
  code: outcomeCodeSchema.optional(),
  minGoals: z.number().optional(),
  maxGoals: z.number().nullable().optional(),
  minCards: z.number().optional(),
  maxCards: z.number().nullable().optional(),
  minCorners: z.number().optional(),
  maxCorners: z.number().nullable().optional(),
});

export type Outcome = z.infer<typeof outcomeSchema>;

export const marketSchema = z.object({
  id: z.string(),
  matchId: z.string(),
  type: marketTypeSchema,
  label: z.string(),
  lockTime: z.string(),
  outcomes: z.array(outcomeSchema),
  // Optional per-market settlement values for dynamic markets
  resultYesNo: z.boolean().optional(),
  resultNumber: z.number().optional(),
  hidden: z.boolean().optional(),
});

export type Market = z.infer<typeof marketSchema>;

// Bet schema
export const betSchema = z.object({
  id: z.string(),
  userId: z.string(),
  matchId: z.string(),
  marketId: z.string(),
  outcomeId: z.string(),
  amount: z.number(),
  oddsAtPlacement: z.number(),
  status: z.enum(["pending", "won", "lost"]).optional(),
  payout: z.number().optional(),
  createdAt: z.string(),
});

export const insertBetSchema = z.object({
  marketId: z.string(),
  outcomeId: z.string(),
  amount: z.number().positive("Amount must be positive"),
});

export type Bet = z.infer<typeof betSchema>;
export type InsertBet = z.infer<typeof insertBetSchema>;

// Deposit schema
export const depositRequestSchema = z.object({
  id: z.string(),
  userId: z.string(),
  amount: z.number(),
  acceptedDisclaimer: z.boolean(),
  status: z.enum(["pending", "approved", "rejected"]),
  createdAt: z.string(),
});

export const insertDepositSchema = z.object({
  amount: z.number().positive("Amount must be positive"),
  acceptedDisclaimer: z.boolean().refine((val) => val === true, {
    message: "You must accept the disclaimer",
  }),
});

export type DepositRequest = z.infer<typeof depositRequestSchema>;
export type InsertDeposit = z.infer<typeof insertDepositSchema>;

// Session schema
export const sessionSchema = z.object({
  token: z.string(),
  userId: z.string(),
});

export type Session = z.infer<typeof sessionSchema>;

// API response schemas
export const authResponseSchema = z.object({
  user: publicUserSchema,
  token: z.string(),
});

export type AuthResponse = z.infer<typeof authResponseSchema>;

export const matchDataResponseSchema = z.object({
  match: matchSchema.nullable(),
  markets: z.array(marketSchema),
});

export type MatchDataResponse = z.infer<typeof matchDataResponseSchema>;

export const oddsResponseSchema = z.object({
  odds: z.record(z.string(), z.number().nullable()),
});

export type OddsResponse = z.infer<typeof oddsResponseSchema>;

export const betResponseSchema = z.object({
  user: publicUserSchema,
  bet: betSchema,
});

export type BetResponse = z.infer<typeof betResponseSchema>;
