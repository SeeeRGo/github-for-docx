import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { protectedProcedure, createTRPCRouter } from '../trpc'

export const branchesRouter = createTRPCRouter({
  list: protectedProcedure
    .input(z.object({ repositoryId: z.string() }))
    .query(async ({ ctx, input }) => {
      const branches = await ctx.prisma.branch.findMany({
        where: { repositoryId: input.repositoryId },
        include: {
          _count: { select: { pullRequests: true } }
        },
        orderBy: { createdAt: 'desc' }
      })
      return branches
    }),

  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const branch = await ctx.prisma.branch.findUnique({
        where: { id: input.id },
        include: {
          repository: {
            include: {
              owner: { select: { id: true, name: true, image: true } },
              documents: { select: { id: true, title: true } }
            }
          },
          pullRequests: {
            where: { status: 'open' },
            include: {
              author: { select: { id: true, name: true, image: true } },
              document: { select: { id: true, title: true } }
            }
          }
        }
      })

      if (!branch) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Branch not found' })
      }

      return branch
    }),

  create: protectedProcedure
    .input(z.object({
      repositoryId: z.string(),
      name: z.string().min(1).max(100),
      sourceBranchId: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const sourceBranch = input.sourceBranchId
        ? await ctx.prisma.branch.findUnique({ where: { id: input.sourceBranchId } })
        : await ctx.prisma.branch.findFirst({
            where: { repositoryId: input.repositoryId, isDefault: true }
          })

      if (!sourceBranch) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Source branch not found' })
      }

      // Check if branch already exists
      const existing = await ctx.prisma.branch.findUnique({
        where: { repositoryId_name: { repositoryId: input.repositoryId, name: input.name } }
      })

      if (existing) {
        throw new TRPCError({ code: 'CONFLICT', message: 'Branch with this name already exists' })
      }

      const branch = await ctx.prisma.branch.create({
        data: {
          repositoryId: input.repositoryId,
          name: input.name,
        },
        include: {
          repository: { select: { id: true, name: true } }
        }
      })

      return branch
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const branch = await ctx.prisma.branch.findUnique({
        where: { id: input.id },
        include: { repository: true }
      })

      if (!branch) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Branch not found' })
      }

      if (branch.isDefault) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot delete default branch' })
      }

      // Check ownership
      const isOwner = branch.repository.ownerId === ctx.session.user.id

      if (!isOwner) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to delete this branch' })
      }

      await ctx.prisma.branch.delete({ where: { id: input.id } })
      return { success: true }
    }),

  getLatestVersion: protectedProcedure
    .input(z.object({ 
      branchId: z.string(),
      documentId: z.string().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const where: { branchId: string; documentId?: string } = { branchId: input.branchId }
      if (input.documentId) {
        where.documentId = input.documentId
      }

      const version = await ctx.prisma.documentVersion.findFirst({
        where,
        include: {
          author: { select: { id: true, name: true, image: true } },
          document: { select: { id: true, title: true } }
        },
        orderBy: { version: 'desc' }
      })

      return version
    }),
})
