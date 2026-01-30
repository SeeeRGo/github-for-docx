import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { protectedProcedure, createTRPCRouter } from '../trpc'

export const commentsRouter = createTRPCRouter({
  list: protectedProcedure
    .input(z.object({
      documentId: z.string().optional(),
      pullRequestId: z.string().optional(),
      resolved: z.boolean().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const where: Record<string, unknown> = {}
      if (input.documentId) where.documentId = input.documentId
      if (input.pullRequestId) where.pullRequestId = input.pullRequestId
      if (typeof input.resolved === 'boolean') where.resolved = input.resolved

      const comments = await ctx.prisma.comment.findMany({
        where: {
          ...where,
          parentCommentId: null // Only top-level comments
        },
        include: {
          author: { select: { id: true, name: true, image: true } },
          replies: {
            include: {
              author: { select: { id: true, name: true, image: true } }
            },
            orderBy: { createdAt: 'asc' }
          }
        },
        orderBy: { createdAt: 'desc' }
      })
      return comments
    }),

  create: protectedProcedure
    .input(z.object({
      content: z.string().min(1).max(10000),
      documentId: z.string(),
      pullRequestId: z.string().optional(),
      parentCommentId: z.string().optional(),
      position: z.string().optional(), // JSON string for inline comments
    }))
    .mutation(async ({ ctx, input }) => {
      const comment = await ctx.prisma.comment.create({
        data: {
          content: input.content,
          documentId: input.documentId,
          pullRequestId: input.pullRequestId,
          parentCommentId: input.parentCommentId,
          position: input.position,
          authorId: ctx.session.user.id,
        },
        include: {
          author: { select: { id: true, name: true, image: true } },
          replies: {
            include: {
              author: { select: { id: true, name: true, image: true } }
            }
          }
        }
      })
      return comment
    }),

  update: protectedProcedure
    .input(z.object({
      id: z.string(),
      content: z.string().min(1).max(10000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      const existing = await ctx.prisma.comment.findUnique({
        where: { id },
        select: { authorId: true }
      })

      if (!existing) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' })
      }

      if (existing.authorId !== ctx.session.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to edit this comment' })
      }

      return ctx.prisma.comment.update({
        where: { id },
        data,
        include: { author: { select: { id: true, name: true, image: true } } }
      })
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const comment = await ctx.prisma.comment.findUnique({
        where: { id: input.id },
        select: { authorId: true }
      })

      if (!comment) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' })
      }

      if (comment.authorId !== ctx.session.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to delete this comment' })
      }

      await ctx.prisma.comment.delete({ where: { id: input.id } })
      return { success: true }
    }),

  resolve: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const comment = await ctx.prisma.comment.findUnique({
        where: { id: input.id }
      })

      if (!comment) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' })
      }

      return ctx.prisma.comment.update({
        where: { id: input.id },
        data: {
          resolved: true,
          resolvedBy: ctx.session.user.id,
          resolvedAt: new Date()
        },
        include: { author: { select: { id: true, name: true, image: true } } }
      })
    }),

  unresolve: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const comment = await ctx.prisma.comment.findUnique({
        where: { id: input.id }
      })

      if (!comment) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' })
      }

      return ctx.prisma.comment.update({
        where: { id: input.id },
        data: {
          resolved: false,
          resolvedBy: null,
          resolvedAt: null
        }
      })
    }),

  getReplies: protectedProcedure
    .input(z.object({ parentCommentId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.prisma.comment.findMany({
        where: { parentCommentId: input.parentCommentId },
        include: {
          author: { select: { id: true, name: true, image: true } }
        },
        orderBy: { createdAt: 'asc' }
      })
    }),
})
