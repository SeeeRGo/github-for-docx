import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthSession, checkRepositoryAccess } from "./utils";

// List reviews for a pull request
export const list = query({
  args: {
    pullRequestId: v.id("pullRequests"),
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

    return await ctx.db
      .query("reviews")
      .withIndex("by_pull_request", (q) =>
        q.eq("pullRequestId", args.pullRequestId)
      )
      .order("desc")
      .collect();
  },
});

// Create or update review
export const create = mutation({
  args: {
    pullRequestId: v.id("pullRequests"),
    status: v.string(), // approved, changes_requested, commented
    body: v.optional(v.string()),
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

    // Prevent self-review
    if (pr.authorId === session.user.id) {
      throw new Error("Cannot review your own pull request");
    }

    const document = await ctx.db.get(pr.documentId);
    if (!document) {
      throw new Error("Document not found");
    }

    // Check read access
    const hasAccess = await checkRepositoryAccess(
      ctx,
      document.repositoryId,
      session.user.id,
      "read"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    // Check for existing review
    const existingReview = await ctx.db
      .query("reviews")
      .withIndex("by_pull_request_reviewer", (q) =>
        q.eq("pullRequestId", args.pullRequestId).eq("reviewerId", session.user.id)
      )
      .unique();

    const now = Date.now();

    if (existingReview) {
      // Update existing review
      await ctx.db.patch(existingReview._id, {
        status: args.status,
        body: args.body,
        updatedAt: now,
      });
      return await ctx.db.get(existingReview._id);
    }

    // Create new review
    const reviewId = await ctx.db.insert("reviews", {
      pullRequestId: args.pullRequestId,
      reviewerId: session.user.id,
      status: args.status,
      body: args.body,
      createdAt: now,
      updatedAt: now,
    });

    return await ctx.db.get(reviewId);
  },
});

// Get pending reviews for current user
export const getMyPendingReviews = query({
  args: {},
  handler: async (ctx) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_reviewer", (q) => q.eq("reviewerId", session.user.id))
      .filter((q) => q.eq(q.field("status"), "pending"))
      .order("desc")
      .collect();

    // Enrich with pull request data
    const enrichedReviews = await Promise.all(
      reviews.map(async (review) => {
        const pr = await ctx.db.get(review.pullRequestId);
        if (!pr) return null;

        const document = await ctx.db.get(pr.documentId);
        if (!document) return null;

        return {
          ...review,
          pullRequest: {
            ...pr,
            document: {
              id: document._id,
              title: document.title,
            },
          },
        };
      })
    );

    return enrichedReviews.filter((r) => r !== null);
  },
});
