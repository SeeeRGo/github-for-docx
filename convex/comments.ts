import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthSession, checkRepositoryAccess } from "./utils";

// List comments
export const list = query({
  args: {
    documentId: v.optional(v.id("documents")),
    pullRequestId: v.optional(v.id("pullRequests")),
    resolved: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    let query = ctx.db.query("comments");

    if (args.documentId) {
      query = query.withIndex("by_document", (q) =>
        q.eq("documentId", args.documentId!)
      );
    } else if (args.pullRequestId) {
      query = query.withIndex("by_pull_request", (q) =>
        q.eq("pullRequestId", args.pullRequestId!)
      );
    }

    // Only top-level comments
    query = query.filter((q) => q.eq(q.field("parentCommentId"), undefined));

    if (typeof args.resolved === "boolean") {
      query = query.filter((q) => q.eq(q.field("resolved"), args.resolved!));
    }

    return await query.order("desc").collect();
  },
});

// Create comment
export const create = mutation({
  args: {
    content: v.string(),
    documentId: v.id("documents"),
    pullRequestId: v.optional(v.id("pullRequests")),
    parentCommentId: v.optional(v.id("comments")),
    position: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const document = await ctx.db.get(args.documentId);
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

    const now = Date.now();

    const commentId = await ctx.db.insert("comments", {
      content: args.content,
      documentId: args.documentId,
      pullRequestId: args.pullRequestId,
      authorId: session.user.id,
      parentCommentId: args.parentCommentId,
      position: args.position,
      resolved: false,
      createdAt: now,
      updatedAt: now,
    });

    return await ctx.db.get(commentId);
  },
});

// Update comment
export const update = mutation({
  args: {
    id: v.id("comments"),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const comment = await ctx.db.get(args.id);
    if (!comment) {
      throw new Error("Comment not found");
    }

    // Only author can edit
    if (comment.authorId !== session.user.id) {
      throw new Error("Forbidden");
    }

    await ctx.db.patch(args.id, {
      content: args.content,
      updatedAt: Date.now(),
    });

    return await ctx.db.get(args.id);
  },
});

// Delete comment
export const remove = mutation({
  args: { id: v.id("comments") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const comment = await ctx.db.get(args.id);
    if (!comment) {
      throw new Error("Comment not found");
    }

    // Only author can delete
    if (comment.authorId !== session.user.id) {
      throw new Error("Forbidden");
    }

    // Delete replies
    const replies = await ctx.db
      .query("comments")
      .withIndex("by_parent", (q) => q.eq("parentCommentId", args.id))
      .collect();

    for (const reply of replies) {
      await ctx.db.delete(reply._id);
    }

    await ctx.db.delete(args.id);

    return { success: true };
  },
});

// Resolve comment
export const resolve = mutation({
  args: { id: v.id("comments") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const comment = await ctx.db.get(args.id);
    if (!comment) {
      throw new Error("Comment not found");
    }

    const document = await ctx.db.get(comment.documentId);
    if (!document) {
      throw new Error("Document not found");
    }

    // Check write access to resolve
    const hasAccess = await checkRepositoryAccess(
      ctx,
      document.repositoryId,
      session.user.id,
      "write"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    const now = Date.now();

    await ctx.db.patch(args.id, {
      resolved: true,
      resolvedBy: session.user.id,
      resolvedAt: now,
      updatedAt: now,
    });

    return await ctx.db.get(args.id);
  },
});

// Unresolve comment
export const unresolve = mutation({
  args: { id: v.id("comments") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const comment = await ctx.db.get(args.id);
    if (!comment) {
      throw new Error("Comment not found");
    }

    const document = await ctx.db.get(comment.documentId);
    if (!document) {
      throw new Error("Document not found");
    }

    // Check write access to unresolve
    const hasAccess = await checkRepositoryAccess(
      ctx,
      document.repositoryId,
      session.user.id,
      "write"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    await ctx.db.patch(args.id, {
      resolved: false,
      resolvedBy: undefined,
      resolvedAt: undefined,
      updatedAt: Date.now(),
    });

    return await ctx.db.get(args.id);
  },
});

// Get replies for a comment
export const getReplies = query({
  args: { parentCommentId: v.id("comments") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const parentComment = await ctx.db.get(args.parentCommentId);
    if (!parentComment) {
      throw new Error("Comment not found");
    }

    const document = await ctx.db.get(parentComment.documentId);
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
      .query("comments")
      .withIndex("by_parent", (q) => q.eq("parentCommentId", args.parentCommentId))
      .order("asc")
      .collect();
  },
});
