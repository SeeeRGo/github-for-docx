import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthSession, checkRepositoryAccess } from "./utils";

// List documents in a repository
export const list = query({
  args: {
    repositoryId: v.id("repositories"),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    // Check access
    const hasAccess = await checkRepositoryAccess(
      ctx,
      args.repositoryId,
      session.user.id,
      "read"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    return await ctx.db
      .query("documents")
      .withIndex("by_repository", (q) => q.eq("repositoryId", args.repositoryId))
      .order("desc")
      .collect();
  },
});

// Get document by ID
export const getById = query({
  args: { id: v.id("documents") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const document = await ctx.db.get(args.id);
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

    return document;
  },
});

// Create document
export const create = mutation({
  args: {
    repositoryId: v.id("repositories"),
    title: v.string(),
    description: v.optional(v.string()),
    fileContent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    // Check write access
    const hasAccess = await checkRepositoryAccess(
      ctx,
      args.repositoryId,
      session.user.id,
      "write"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    // Get default branch
    const defaultBranch = await ctx.db
      .query("branches")
      .withIndex("by_repository", (q) =>
        q.eq("repositoryId", args.repositoryId)
      )
      .filter((q) => q.eq(q.field("isDefault"), true))
      .unique();

    if (!defaultBranch) {
      throw new Error("Repository has no default branch");
    }

    const now = Date.now();

    // Create document
    const documentId = await ctx.db.insert("documents", {
      title: args.title,
      description: args.description,
      repositoryId: args.repositoryId,
      authorId: session.user.id,
      createdAt: now,
      updatedAt: now,
    });

    // Create initial version
    await ctx.db.insert("documentVersions", {
      documentId,
      version: 1,
      branchId: defaultBranch._id,
      filePath: `/uploads/${args.repositoryId}/${args.title.replace(/[^a-zA-Z0-9]/g, "_")}_v1.docx`,
      commitHash: `initial_${now}`,
      commitMessage: "Initial upload",
      authorId: session.user.id,
      content: args.fileContent,
      createdAt: now,
    });

    return await ctx.db.get(documentId);
  },
});

// Update document
export const update = mutation({
  args: {
    id: v.id("documents"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const document = await ctx.db.get(args.id);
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

    await ctx.db.patch(args.id, {
      title: args.title,
      description: args.description,
      updatedAt: Date.now(),
    });

    return await ctx.db.get(args.id);
  },
});

// Delete document
export const remove = mutation({
  args: { id: v.id("documents") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const document = await ctx.db.get(args.id);
    if (!document) {
      throw new Error("Document not found");
    }

    // Check admin access
    const hasAccess = await checkRepositoryAccess(
      ctx,
      document.repositoryId,
      session.user.id,
      "admin"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    // Delete versions
    const versions = await ctx.db
      .query("documentVersions")
      .withIndex("by_document", (q) => q.eq("documentId", args.id))
      .collect();

    for (const version of versions) {
      await ctx.db.delete(version._id);
    }

    // Delete comments
    const comments = await ctx.db
      .query("comments")
      .withIndex("by_document", (q) => q.eq("documentId", args.id))
      .collect();

    for (const comment of comments) {
      await ctx.db.delete(comment._id);
    }

    // Delete pull requests
    const pullRequests = await ctx.db
      .query("pullRequests")
      .withIndex("by_document", (q) => q.eq("documentId", args.id))
      .collect();

    for (const pr of pullRequests) {
      // Delete reviews
      const reviews = await ctx.db
        .query("reviews")
        .withIndex("by_pull_request", (q) => q.eq("pullRequestId", pr._id))
        .collect();
      for (const review of reviews) {
        await ctx.db.delete(review._id);
      }
      await ctx.db.delete(pr._id);
    }

    // Delete document
    await ctx.db.delete(args.id);

    return { success: true };
  },
});

// Get document versions
export const getVersions = query({
  args: {
    documentId: v.id("documents"),
    limit: v.optional(v.number()),
    cursor: v.optional(v.string()),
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

    const limit = args.limit ?? 50;
    let query = ctx.db
      .query("documentVersions")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId));

    if (args.cursor) {
      query = query.filter((q) => q.lt(q.field("_id"), args.cursor!));
    }

    const versions = await query.order("desc").take(limit + 1);

    let nextCursor: string | undefined = undefined;
    if (versions.length > limit) {
      const nextItem = versions.pop();
      nextCursor = nextItem!._id;
    }

    return { versions, nextCursor };
  },
});
