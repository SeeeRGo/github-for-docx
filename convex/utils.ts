import { Doc, Id } from "./_generated/dataModel";
import { QueryCtx, MutationCtx } from "./_generated/server";

// Helper to get current user from auth context
export async function getCurrentUser(ctx: QueryCtx | MutationCtx) {
  const userId = (ctx.auth as { userId?: string } | undefined)?.userId;
  if (!userId) return null;
  return await ctx.db.get("users", userId as Id<"users">);
}

// Get current auth session
export async function getAuthSession(ctx: QueryCtx | MutationCtx) {
  const user = await getCurrentUser(ctx);
  if (!user) return null;
  return {
    user: {
      id: user._id,
      email: user.email,
      name: user.name,
      image: user.image,
    },
  };
}

// Helper to check if user has access to repository
export async function checkRepositoryAccess(
  ctx: QueryCtx | MutationCtx,
  repositoryId: Id<"repositories">,
  userId: Id<"users">,
  requiredRole?: "owner" | "admin" | "write" | "read"
): Promise<boolean> {
  const repository = await ctx.db.get("repositories", repositoryId);
  if (!repository) return false;

  // Owner has full access
  if (repository.ownerId === userId) return true;

  // Check collaborator role - use fullTableScan since type inference isn't working
  const collaborators = await ctx.db
    .query("repositoryCollaborators")
    .collect();
  
  const collaborator = collaborators.find(
    c => c.repositoryId === repositoryId && c.userId === userId
  );

  if (!collaborator) return false;

  const roleHierarchy = { owner: 4, admin: 3, write: 2, read: 1 };
  const userRoleLevel = roleHierarchy[collaborator.role as keyof typeof roleHierarchy] || 0;
  const requiredLevel = requiredRole ? roleHierarchy[requiredRole] : 1;

  return userRoleLevel >= requiredLevel;
}

// Helper to generate a unique ID (CUID-like)
export function generateId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).substr(2, 9)}`;
}
