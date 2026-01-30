import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { protectedProcedure, createTRPCRouter } from '../trpc'

export const pullRequestsRouter = createTRPCRouter({
  list: protectedProcedure
    .input(z.object({
      repositoryId: z.string().optional(),
      documentId: z.string().optional(),
      status: z.enum(['open', 'merged', 'closed', 'draft']).optional(),
      authorId: z.string().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const where: Record<string, unknown> = {}
      if (input.repositoryId) where.repositoryId = input.repositoryId
      if (input.documentId) where.documentId = input.documentId
      if (input.status) where.status = input.status
      if (input.authorId) where.authorId = input.authorId

      const pullRequests = await ctx.prisma.pullRequest.findMany({
        where,
        include: {
          author: { select: { id: true, name: true, image: true } },
          document: { select: { id: true, title: true } },
          sourceBranch: { select: { id: true, name: true } },
          targetBranch: { select: { id: true, name: true } },
          _count: { select: { reviews: true, comments: true } }
        },
        orderBy: { createdAt: 'desc' }
      })
      return pullRequests
    }),

  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const pr = await ctx.prisma.pullRequest.findUnique({
        where: { id: input.id },
        include: {
          author: { select: { id: true, name: true, image: true } },
          document: {
            include: {
              repository: { select: { id: true, name: true } }
            }
          },
          sourceBranch: { select: { id: true, name: true, repository: { select: { id: true, name: true } } } },
          targetBranch: { select: { id: true, name: true } },
          reviews: {
            include: {
              reviewer: { select: { id: true, name: true, image: true } }
            }
          },
          comments: {
            include: {
              author: { select: { id: true, name: true, image: true } },
              replies: {
                include: {
                  author: { select: { id: true, name: true, image: true } }
                }
              }
            },
            where: { parentCommentId: null },
            orderBy: { createdAt: 'asc' }
          }
        }
      })

      if (!pr) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Pull request not found' })
      }

      return pr
    }),

  create: protectedProcedure
    .input(z.object({
      title: z.string().min(1).max(255),
      description: z.string().max(5000).optional(),
      sourceBranchId: z.string(),
      targetBranchId: z.string(),
      documentId: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      // Verify branches exist and are in the same repository
      const [sourceBranch, targetBranch] = await Promise.all([
        ctx.prisma.branch.findUnique({ 
          where: { id: input.sourceBranchId },
          include: { repository: true }
        }),
        ctx.prisma.branch.findUnique({ 
          where: { id: input.targetBranchId },
          include: { repository: true }
        })
      ])

      if (!sourceBranch || !targetBranch) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'One or both branches not found' })
      }

      if (sourceBranch.repositoryId !== targetBranch.repositoryId) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Branches must be in the same repository' })
      }

      if (sourceBranch.id === targetBranch.id) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Source and target branches must be different' })
      }

      const pr = await ctx.prisma.pullRequest.create({
        data: {
          title: input.title,
          description: input.description,
          sourceBranchId: input.sourceBranchId,
          targetBranchId: input.targetBranchId,
          documentId: input.documentId,
          authorId: ctx.session.user.id,
          status: 'open',
        },
        include: {
          author: { select: { id: true, name: true, image: true } },
          sourceBranch: { select: { id: true, name: true } },
          targetBranch: { select: { id: true, name: true } },
          document: { select: { id: true, title: true } }
        }
      })

      return pr
    }),

  update: protectedProcedure
    .input(z.object({
      id: z.string(),
      title: z.string().min(1).max(255).optional(),
      description: z.string().max(5000).optional(),
      status: z.enum(['open', 'merged', 'closed', 'draft']).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      const existing = await ctx.prisma.pullRequest.findUnique({
        where: { id },
        select: { authorId: true, status: true }
      })

      if (!existing) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Pull request not found' })
      }

      if (existing.authorId !== ctx.session.user.id && data.status) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to change status' })
      }

      return ctx.prisma.pullRequest.update({
        where: { id },
        data,
        include: {
          author: { select: { id: true, name: true, image: true } },
          sourceBranch: { select: { id: true, name: true } },
          targetBranch: { select: { id: true, name: true } }
        }
      })
    }),

  merge: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const pr = await ctx.prisma.pullRequest.findUnique({
        where: { id: input.id },
        include: {
          sourceBranch: { include: { repository: true } },
          targetBranch: true,
          reviews: true
        }
      })

      if (!pr) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Pull request not found' })
      }

      if (pr.status !== 'open') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Pull request is not open' })
      }

      // Check if mergeable (all reviews approved)
      const hasApprovedReview = pr.reviews.some(r => r.status === 'approved')
      if (!hasApprovedReview) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Pull request must have at least one approved review' })
      }

      // TODO: Implement actual merge logic (copy file content from source to target branch)

      const merged = await ctx.prisma.pullRequest.update({
        where: { id: input.id },
        data: {
          status: 'merged',
          mergedAt: new Date(),
          mergedBy: ctx.session.user.id
        },
        include: {
          author: { select: { id: true, name: true, image: true } },
          sourceBranch: { select: { id: true, name: true } },
          targetBranch: { select: { id: true, name: true } }
        }
      })

      return merged
    }),

  close: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const pr = await ctx.prisma.pullRequest.findUnique({
        where: { id: input.id },
        select: { authorId: true, status: true }
      })

      if (!pr) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Pull request not found' })
      }

      if (pr.authorId !== ctx.session.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the author can close this pull request' })
      }

      if (pr.status !== 'open') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Can only close open pull requests' })
      }

      return ctx.prisma.pullRequest.update({
        where: { id: input.id },
        data: {
          status: 'closed',
          closedAt: new Date(),
          closedBy: ctx.session.user.id
        }
      })
    }),

  requestReview: protectedProcedure
    .input(z.object({
      pullRequestId: z.string(),
      reviewerId: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      // Create a pending review request
      return ctx.prisma.review.create({
        data: {
          pullRequestId: input.pullRequestId,
          reviewerId: input.reviewerId,
          status: 'pending'
        },
        include: {
          reviewer: { select: { id: true, name: true, image: true } }
        }
      })
    }),
})
