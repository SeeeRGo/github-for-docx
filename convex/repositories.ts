import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthSession, checkRepositoryAccess } from "./utils";

// List repositories for current user
export const list = query({
  args: {
    userId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const currentUserId = session.user.id;

    // If filtering by specific user
    if (args.userId) {
      const repos = await ctx.db
        .query("repositories")
        .collect();
      return repos.filter(r => r.ownerId === args.userId);
    }

    // Get repositories owned by current user
    const allRepos = await ctx.db
      .query("repositories")
      .collect();
    
    const ownedRepos = allRepos.filter(r => r.ownerId === currentUserId);

    // Get repositories where user is a collaborator
    const collaborations = await ctx.db
      .query("repositoryCollaborators")
      .collect();
    
    const userCollaborations = collaborations.filter(c => c.userId === currentUserId);

    const collabRepos = await Promise.all(
      userCollaborations.map((c) => ctx.db.get("repositories", c.repositoryId))
    );

    // Combine and deduplicate
    const allReposList = [...ownedRepos];
    for (const repo of collabRepos) {
      if (repo && !allReposList.find((r) => r._id === repo._id)) {
        allReposList.push(repo);
      }
    }

    // Sort by updatedAt desc
    return allReposList.sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

// Get repository by ID
export const getById = query({
  args: { id: v.id("repositories") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const repository = await ctx.db.get("repositories", args.id);
    if (!repository) {
      throw new Error("Repository not found");
    }

    // Check access
    const hasAccess = await checkRepositoryAccess(
      ctx,
      args.id,
      session.user.id as any,
      "read"
    );
    if (!hasAccess) {
      throw new Error("Forbidden");
    }

    return repository;
  },
});

// Create repository
export const create = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const now = Date.now();

    // Create repository
    const repositoryId = await ctx.db.insert("repositories", {
      name: args.name,
      description: args.description,
      ownerId: session.user.id,
      createdAt: now,
      updatedAt: now,
    });

    // Create default main branch
    await ctx.db.insert("branches", {
      name: "main",
      repositoryId,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    });

    return await ctx.db.get("repositories", repositoryId);
  },
});

// Update repository
export const update = mutation({
  args: {
    id: v.id("repositories"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const repository = await ctx.db.get("repositories", args.id);
    if (!repository) {
      throw new Error("Repository not found");
    }

    // Only owner can update
    if (repository.ownerId !== session.user.id) {
      throw new Error("Forbidden");
    }

    await ctx.db.patch(args.id, {
      name: args.name,
      description: args.description,
      updatedAt: Date.now(),
    });

    return await ctx.db.get("repositories", args.id);
  },
});

// Delete repository
export const remove = mutation({
  args: { id: v.id("repositories") },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const repository = await ctx.db.get("repositories", args.id);
    if (!repository) {
      throw new Error("Repository not found");
    }

    // Only owner can delete
    if (repository.ownerId !== session.user.id) {
      throw new Error("Forbidden");
    }

    // Delete related data
    const allBranches = await ctx.db
      .query("branches")
      .collect();
    const branches = allBranches.filter(b => b.repositoryId === args.id);

    const allDocuments = await ctx.db
      .query("documents")
      .collect();
    const documents = allDocuments.filter(d => d.repositoryId === args.id);

    const allCollaborators = await ctx.db
      .query("repositoryCollaborators")
      .collect();
    const collaborators = allCollaborators.filter(c => c.repositoryId === args.id);

    // Delete branches
    for (const branch of branches) {
      await ctx.db.delete(branch._id);
    }

    // Delete documents and their versions
    for (const doc of documents) {
      const allVersions = await ctx.db
        .query("documentVersions")
        .collect();
      const versions = allVersions.filter(v => v.documentId === doc._id);
      for (const version of versions) {
        await ctx.db.delete(version._id);
      }
      await ctx.db.delete(doc._id);
    }

    // Delete collaborators
    for (const collab of collaborators) {
      await ctx.db.delete(collab._id);
    }

    // Delete repository
    await ctx.db.delete(args.id);

    return { success: true };
  },
});

// Add collaborator
export const addCollaborator = mutation({
  args: {
    repositoryId: v.id("repositories"),
    userId: v.id("users"),
    role: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const repository = await ctx.db.get("repositories", args.repositoryId);
    if (!repository) {
      throw new Error("Repository not found");
    }

    // Check if user is owner or admin
    const isOwner = repository.ownerId === session.user.id;
    
    const allCollaborators = await ctx.db
      .query("repositoryCollaborators")
      .collect();
    const existingCollab = allCollaborators.find(
      c => c.repositoryId === args.repositoryId && c.userId === session.user.id
    );

    const isAdmin = existingCollab?.role === "admin";

    if (!isOwner && !isAdmin) {
      throw new Error("Forbidden");
    }

    // Check if collaborator already exists
    const existing = allCollaborators.find(
      c => c.repositoryId === args.repositoryId && c.userId === args.userId
    );

    if (existing) {
      // Update role
      await ctx.db.patch(existing._id, { role: args.role });
      return await ctx.db.get("repositoryCollaborators", existing._id);
    }

    // Create new collaborator
    const collabId = await ctx.db.insert("repositoryCollaborators", {
      repositoryId: args.repositoryId,
      userId: args.userId,
      role: args.role,
      createdAt: Date.now(),
    });

    return await ctx.db.get("repositoryCollaborators", collabId);
  },
});

// Remove collaborator
export const removeCollaborator = mutation({
  args: {
    repositoryId: v.id("repositories"),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const session = await getAuthSession(ctx);
    if (!session?.user) {
      throw new Error("Unauthorized");
    }

    const repository = await ctx.db.get("repositories", args.repositoryId);
    if (!repository) {
      throw new Error("Repository not found");
    }

    // Cannot remove owner
    if (args.userId === repository.ownerId) {
      throw new Error("Cannot remove repository owner");
    }

    const isOwner = repository.ownerId === session.user.id;
    const isSelf = args.userId === session.user.id;

    const allCollaborators = await ctx.db
      .query("repositoryCollaborators")
      .collect();
    
    const existingCollab = allCollaborators.find(
      c => c.repositoryId === args.repositoryId && c.userId === session.user.id
    );

    const isAdmin = existingCollab?.role === "admin";

    if (!isOwner && !isAdmin && !isSelf) {
      throw new Error("Forbidden");
    }

    const collabToRemove = allCollaborators.find(
      c => c.repositoryId === args.repositoryId && c.userId === args.userId
    );

    if (collabToRemove) {
      await ctx.db.delete(collabToRemove._id);
    }

    return { success: true };
  },
});
