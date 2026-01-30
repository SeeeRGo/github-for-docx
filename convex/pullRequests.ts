import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthSession, checkRepositoryAccess } from "./utils";

// List pull requests
export const list = query({
  args: {
    repositoryId: v.optional(v.id("repositories")),
    documentId: v.optional(v.id("documents")),
    status: v.optional(v.string()),
    authorId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    let query = ctx.db.query("pullRequests");

    if (args.documentId) {
      query = query.withIndex("by_document", (q) =>
        q.eq("documentId", args.documentId!)
      );
    } else if (args.authorId) {
      query = query.withIndex("by_author", (q) =>
        q.eq("authorId", args.authorId!)
      );
    } else if (args.status) {
      query = query.withIndex("by_status", (q) =>
        q.eq("status", args.status!)
      );
    }

    // If repositoryId is specified, filter by checking branches
    if (args.repositoryId) {
      const branches = await ctx.db
        .query("branches")
        .withIndex("by_repository", (q) =>
          q.eq("repositoryId", args.repositoryId!)
        )
        .collect();

      const branchIds = new Set(branches.map((b) => b._id));

      const allPRs = await query.collect();
      return allPRs
        .filter(
          (pr) =>
            branchIds.has(pr.sourceBranchId) || branchIds.has(pr.targetBranchId)
        )
        .sort((a, b) => b.createdAt - a.createdAt);
    }

    return await query.order("desc").collect();
  },
});

// Get pull request by ID
export const getById = query({
  args: { id: v.id("pullRequests") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const pr = await ctx.db.get(args.id);
    if (!pr) {
      throw new Error("Pull request not found");
    }

    const document = await ctx.db.get(pr.documentId);
    if (!document) {
      throw new Error("Document not found");
    }

    // Check access
    const hasAccess = await checkRepositoryAccess(
      ctx,
      document.repositoryId,
      session.user.id,
      "read"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    return pr;
  },
});

// Create pull request
export const create = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    sourceBranchId: v.id("branches"),
    targetBranchId: v.id("branches"),
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const [sourceBranch, targetBranch] = await Promise.all([
      ctx.db.get(args.sourceBranchId),
      ctx.db.get(args.targetBranchId),
    ]);

    if (!sourceBranch || !targetBranch) {
      throw new Error("One or both branches not found");
    }

    if (sourceBranch.repositoryId !== targetBranch.repositoryId) {
      throw new Error("Branches must be in the same repository");
    }

    if (sourceBranch._id === targetBranch._id) {
      throw new Error("Source and target branches must be different");
    }

    // Check write access
    const hasAccess = await checkRepositoryAccess(
      ctx,
      sourceBranch.repositoryId,
      session.user.id,
      "write"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    const now = Date.now();

    const prId = await ctx.db.insert("pullRequests", {
      title: args.title,
      description: args.description,
      sourceBranchId: args.sourceBranchId,
      targetBranchId: args.targetBranchId,
      documentId: args.documentId,
      authorId: session.user.id,
      status: "open",
      mergeable: true,
      conflicted: false,
      createdAt: now,
      updatedAt: now,
    });

    return await ctx.db.get(prId);
  },
});

// Update pull request
export const update = mutation({
  args: {
    id: v.id("pullRequests"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    status: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const pr = await ctx.db.get(args.id);
    if (!pr) {
      throw new Error("Pull request not found");
    }

    // Only author can update title/description
    // Only author or admin can change status
    if (args.status && pr.authorId !== session.user.id) {
      const document = await ctx.db.get(pr.documentId);
      if (!document) {
        throw new Error("Document not found");
      }

      const hasAdminAccess = await checkRepositoryAccess(
        ctx,
        document.repositoryId,
        session.user.id,
        "admin"
      );
      if (!hasAdminAccess) {
        throw new Error("Forbidden");
      }
    } else if (
      (args.title || args.description) &&
      pr.authorId !== session.user.id
    ) {
      throw new Error("Forbidden");
    }

    await ctx.db.patch(args.id, {
      title: args.title,
      description: args.description,
      status: args.status,
      updatedAt: Date.now(),
    });

    return await ctx.db.get(args.id);
  },
});

// Merge pull request
export const merge = mutation({
  args: { id: v.id("pullRequests") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const pr = await ctx.db.get(args.id);
    if (!pr) {
      throw new Error("Pull request not found");
    }

    if (pr.status !== "open") {
      throw new Error("Pull request is not open");
    }

    const document = await ctx.db.get(pr.documentId);
    if (!document) {
      throw new Error("Document not found");
    }

    // Check write access
    const hasAccess = await checkRepositoryAccess(
      ctx,
      document.repositoryId,
      session.user.id,
      "write"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    // Check if has approved review
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_pull_request", (q) => q.eq("pullRequestId", args.id))
      .collect();

    const hasApprovedReview = reviews.some((r) => r.status === "approved");
    if (!hasApprovedReview) {
      throw new Error("Pull request must have at least one approved review");
    }

    const now = Date.now();

    await ctx.db.patch(args.id, {
      status: "merged",
      mergedAt: now,
      mergedBy: session.user.id,
      updatedAt: now,
    });

    return await ctx.db.get(args.id);
  },
});

// Close pull request
export const close = mutation({
  args: { id: v.id("pullRequests") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const pr = await ctx.db.get(args.id);
    if (!pr) {
      throw new Error("Pull request not found");
    }

    if (pr.status !== "open") {
      throw new Error("Can only close open pull requests");
    }

    // Only author can close
    if (pr.authorId !== session.user.id) {
      throw new Error("Only the author can close this pull request");
    }

    const now = Date.now();

    await ctx.db.patch(args.id, {
      status: "closed",
      closedAt: now,
      closedBy: session.user.id,
      updatedAt: now,
    });

    return await ctx.db.get(args.id);
  },
});

// Request review
export const requestReview = mutation({
  args: {
    pullRequestId: v.id("pullRequests"),
    reviewerId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const pr = await ctx.db.get(args.pullRequestId);
    if (!pr) {
      throw new Error("Pull request not found");
    }

    // Only author can request reviews
    if (pr.authorId !== session.user.id) {
      throw new Error("Forbidden");
    }

    // Cannot request review from self
    if (args.reviewerId === session.user.id) {
      throw new Error("Cannot request review from yourself");
    }

    const now = Date.now();

    const reviewId = await ctx.db.insert("reviews", {
      pullRequestId: args.pullRequestId,
      reviewerId: args.reviewerId,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    return await ctx.db.get(reviewId);
  },
});
