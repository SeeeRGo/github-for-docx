import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthSession } from "./utils";

// Get current session
export const getSession = query({
  args: {},
  handler: async (ctx) => {
    return await getAuthSession(ctx);
  },
});

// Get user by email (for credentials auth)
export const getUserByEmail = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const users = await ctx.db
      .query("users")
      .collect();
    return users.find(u => u.email === args.email) || null;
  },
});

// Create user (for registration)
export const createUser = mutation({
  args: {
    email: v.string(),
    password: v.optional(v.string()),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const userId = await ctx.db.insert("users", {
      email: args.email,
      password: args.password,
      name: args.name,
      image: args.image,
      createdAt: now,
      updatedAt: now,
    });
    return await ctx.db.get("users", userId);
  },
});

// Update user
export const updateUser = mutation({
  args: {
    userId: v.id("users"),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      name: args.name,
      image: args.image,
      updatedAt: Date.now(),
    });
    return await ctx.db.get("users", args.userId);
  },
});

// Link account (for OAuth providers)
export const linkAccount = mutation({
  args: {
    userId: v.id("users"),
    type: v.string(),
    provider: v.string(),
    providerAccountId: v.string(),
    refresh_token: v.optional(v.string()),
    access_token: v.optional(v.string()),
    expires_at: v.optional(v.number()),
    token_type: v.optional(v.string()),
    scope: v.optional(v.string()),
    id_token: v.optional(v.string()),
    session_state: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const accountId = await ctx.db.insert("accounts", args);
    return await ctx.db.get("accounts", accountId);
  },
});

// Create session
export const createSession = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id("users"),
    expires: v.number(),
  },
  handler: async (ctx, args) => {
    const sessionId = await ctx.db.insert("sessions", args);
    return await ctx.db.get("sessions", sessionId);
  },
});

// Get session by token
export const getSessionByToken = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("sessions")
      .collect();
    return sessions.find(s => s.sessionToken === args.sessionToken) || null;
  },
});

// Delete session
export const deleteSession = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("sessions")
      .collect();
    const session = sessions.find(s => s.sessionToken === args.sessionToken);
    if (session) {
      await ctx.db.delete(session._id);
    }
    return { success: true };
  },
});

// Create verification token
export const createVerificationToken = mutation({
  args: {
    identifier: v.string(),
    token: v.string(),
    expires: v.number(),
  },
  handler: async (ctx, args) => {
    const tokenId = await ctx.db.insert("verificationTokens", args);
    return await ctx.db.get("verificationTokens", tokenId);
  },
});

// Use verification token
export const useVerificationToken = mutation({
  args: {
    identifier: v.string(),
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const tokens = await ctx.db
      .query("verificationTokens")
      .collect();
    
    const verificationToken = tokens.find(
      t => t.identifier === args.identifier && t.token === args.token
    );

    if (verificationToken) {
      await ctx.db.delete(verificationToken._id);
      return verificationToken;
    }
    return null;
  },
});
