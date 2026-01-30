import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthSession, checkRepositoryAccess } from "./utils";

// List versions for a document
export const list = query({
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

// Get version by ID
export const getById = query({
  args: { id: v.id("documentVersions") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const version = await ctx.db.get(args.id);
    if (!version) {
      throw new Error("Version not found");
    }

    const document = await ctx.db.get(version.documentId);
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

    return version;
  },
});

// Compare two versions
export const compare = query({
  args: {
    version1Id: v.id("documentVersions"),
    version2Id: v.id("documentVersions"),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const [version1, version2] = await Promise.all([
      ctx.db.get(args.version1Id),
      ctx.db.get(args.version2Id),
    ]);

    if (!version1 || !version2) {
      throw new Error("One or both versions not found");
    }

    if (version1.documentId !== version2.documentId) {
      throw new Error("Versions belong to different documents");
    }

    const document = await ctx.db.get(version1.documentId);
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

    // Get content for diff
    const content1 = version1.content || `Version ${version1.version} content`;
    const content2 = version2.content || `Version ${version2.version} content`;

    return {
      version1,
      version2,
      content1,
      content2,
    };
  },
});

// Create version
export const create = mutation({
  args: {
    documentId: v.id("documents"),
    branchId: v.id("branches"),
    commitMessage: v.string(),
    content: v.optional(v.string()),
    parentVersionId: v.optional(v.id("documentVersions")),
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

    // Get latest version number
    const latestVersion = await ctx.db
      .query("documentVersions")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .order("desc")
      .first();

    const nextVersion = (latestVersion?.version ?? 0) + 1;
    const now = Date.now();

    const versionId = await ctx.db.insert("documentVersions", {
      documentId: args.documentId,
      branchId: args.branchId,
      version: nextVersion,
      filePath: `/uploads/${document.repositoryId}/${args.documentId}/v${nextVersion}.docx`,
      commitHash: `v${nextVersion}_${now.toString(36)}`,
      commitMessage: args.commitMessage,
      authorId: session.user.id,
      content: args.content,
      parentVersionId: args.parentVersionId,
      createdAt: now,
    });

    // Update document updatedAt
    await ctx.db.patch(args.documentId, { updatedAt: now });

    return await ctx.db.get(versionId);
  },
});

// Rollback to a version
export const rollback = mutation({
  args: {
    documentId: v.id("documents"),
    versionId: v.id("documentVersions"),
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

    const targetVersion = await ctx.db.get(args.versionId);
    if (!targetVersion || targetVersion.documentId !== args.documentId) {
      throw new Error("Version not found");
    }

    // Get latest version number
    const latestVersion = await ctx.db
      .query("documentVersions")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .order("desc")
      .first();

    const nextVersion = (latestVersion?.version ?? 0) + 1;
    const now = Date.now();

    const versionId = await ctx.db.insert("documentVersions", {
      documentId: args.documentId,
      branchId: targetVersion.branchId,
      version: nextVersion,
      filePath: `/uploads/${document.repositoryId}/${args.documentId}/v${nextVersion}.docx`,
      commitHash: `v${nextVersion}_${now.toString(36)}`,
      commitMessage: `Rollback to version ${targetVersion.version}`,
      authorId: session.user.id,
      content: targetVersion.content,
      parentVersionId: targetVersion._id,
      createdAt: now,
    });

    // Update document updatedAt
    await ctx.db.patch(args.documentId, { updatedAt: now });

    return await ctx.db.get(versionId);
  },
});
