import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { protectedProcedure, createTRPCRouter } from '../trpc'

export const reviewsRouter = createTRPCRouter({
  list: protectedProcedure
    .input(z.object({ pullRequestId: z.string() }))
    .query(async ({ ctx, input }) => {
      const reviews = await ctx.prisma.review.findMany({
        where: { pullRequestId: input.pullRequestId },
        include: {
          reviewer: { select: { id: true, name: true, image: true } }
        },
        orderBy: { createdAt: 'desc' }
      })
      return reviews
    }),

  create: protectedProcedure
    .input(z.object({
      pullRequestId: z.string(),
      status: z.enum(['approved', 'changes_requested', 'commented']),
      body: z.string().max(10000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      // Check if user is a reviewer
      const pr = await ctx.prisma.pullRequest.findUnique({
        where: { id: input.pullRequestId },
        select: { authorId: true }
      })

      if (!pr) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Pull request not found' })
      }

      // Prevent self-review
      if (pr.authorId === ctx.session.user.id) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot review your own pull request' })
      }

      // Check for existing review
      const existingReview = await ctx.prisma.review.findFirst({
        where: {
          pullRequestId: input.pullRequestId,
          reviewerId: ctx.session.user.id
        }
      })

      if (existingReview) {
        // Update existing review
        return ctx.prisma.review.update({
          where: { id: existingReview.id },
          data: {
            status: input.status,
            body: input.body
          },
          include: {
            reviewer: { select: { id: true, name: true, image: true } }
          }
        })
      }

      // Create new review
      return ctx.prisma.review.create({
        data: {
          pullRequestId: input.pullRequestId,
          reviewerId: ctx.session.user.id,
          status: input.status,
          body: input.body
        },
        include: {
          reviewer: { select: { id: true, name: true, image: true } }
        }
      })
    }),

  getMyPendingReviews: protectedProcedure
    .query(async ({ ctx }) => {
      const reviews = await ctx.prisma.review.findMany({
        where: {
          reviewerId: ctx.session.user.id,
          status: 'pending'
        },
        include: {
          pullRequest: {
            include: {
              author: { select: { id: true, name: true, image: true } },
              document: { select: { id: true, title: true } },
              sourceBranch: { select: { name: true } },
              targetBranch: { select: { name: true } }
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      })
      return reviews
    }),
})
