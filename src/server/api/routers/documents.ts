import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { protectedProcedure, createTRPCRouter } from '../trpc'

export const documentsRouter = createTRPCRouter({
  list: protectedProcedure
    .input(z.object({ repositoryId: z.string() }))
    .query(async ({ ctx, input }) => {
      const documents = await ctx.prisma.document.findMany({
        where: { repositoryId: input.repositoryId },
        include: {
          author: { select: { id: true, name: true, image: true } },
          _count: { select: { versions: true, comments: true, pullRequests: true } }
        },
        orderBy: { updatedAt: 'desc' }
      })
      return documents
    }),
  
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const document = await ctx.prisma.document.findUnique({
        where: { id: input.id },
        include: {
          author: { select: { id: true, name: true, image: true } },
          repository: {
            include: {
              owner: { select: { id: true, name: true, image: true } },
              branches: { select: { id: true, name: true, isDefault: true } }
            }
          },
          versions: {
            include: {
              author: { select: { id: true, name: true, image: true } },
              branch: { select: { id: true, name: true } }
            },
            orderBy: { version: 'desc' },
            take: 10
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
            orderBy: { createdAt: 'desc' }
          },
          pullRequests: {
            include: {
              author: { select: { id: true, name: true, image: true } },
              sourceBranch: { select: { name: true } },
              targetBranch: { select: { name: true } }
            },
            orderBy: { createdAt: 'desc' },
            take: 5
          }
        }
      })

      if (!document) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Document not found' })
      }

      return document
    }),
  
  create: protectedProcedure
    .input(z.object({
      repositoryId: z.string(),
      title: z.string().min(1).max(255),
      description: z.string().max(1000).optional(),
      fileContent: z.string().optional(), // Base64 encoded DOCX content
    }))
    .mutation(async ({ ctx, input }) => {
      const { fileContent, ...docData } = input

      // Get default branch
      const defaultBranch = await ctx.prisma.branch.findFirst({
        where: { repositoryId: input.repositoryId, isDefault: true }
      })

      if (!defaultBranch) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Repository has no default branch' })
      }

      // Create document with initial version
      const document = await ctx.prisma.document.create({
        data: {
          ...docData,
          authorId: ctx.session.user.id,
          versions: {
            create: {
              version: 1,
              branchId: defaultBranch.id,
              commitHash: 'initial',
              commitMessage: 'Initial upload',
              authorId: ctx.session.user.id,
              filePath: `/uploads/${input.repositoryId}/${input.title.replace(/[^a-zA-Z0-9]/g, '_')}_v1.docx`
            }
          }
        },
        include: {
          author: { select: { id: true, name: true, image: true } },
          versions: true
        }
      })

      return document
    }),

  update: protectedProcedure
    .input(z.object({
      id: z.string(),
      title: z.string().min(1).max(255).optional(),
      description: z.string().max(1000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      const document = await ctx.prisma.document.findUnique({
        where: { id },
        include: { repository: { include: { collaborators: true } } }
      })

      if (!document) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Document not found' })
      }

      // Check permission
      const isOwner = document.authorId === ctx.session.user.id
      const isRepoOwner = document.repository.ownerId === ctx.session.user.id
      const hasAccess = document.repository.collaborators.some(
        (c: { userId: string; role: string }) => c.userId === ctx.session.user.id && ['owner', 'admin', 'write'].includes(c.role)
      )

      if (!isOwner && !isRepoOwner && !hasAccess) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to update this document' })
      }

      return ctx.prisma.document.update({
        where: { id },
        data,
        include: { author: { select: { id: true, name: true, image: true } } }
      })
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const document = await ctx.prisma.document.findUnique({
        where: { id: input.id },
        include: { repository: { include: { collaborators: true } } }
      })

      if (!document) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Document not found' })
      }

      const isOwner = document.authorId === ctx.session.user.id
      const isRepoOwner = document.repository.ownerId === ctx.session.user.id
      const hasAccess = document.repository.collaborators.some(
        (c: { userId: string; role: string }) => c.userId === ctx.session.user.id && ['owner', 'admin'].includes(c.role)
      )

      if (!isOwner && !isRepoOwner && !hasAccess) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to delete this document' })
      }

      await ctx.prisma.document.delete({ where: { id: input.id } })
      return { success: true }
    }),

  getVersions: protectedProcedure
    .input(z.object({ 
      documentId: z.string(),
      limit: z.number().min(1).max(100).default(50),
      cursor: z.string().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const versions = await ctx.prisma.documentVersion.findMany({
        where: { documentId: input.documentId },
        include: {
          author: { select: { id: true, name: true, image: true } },
          branch: { select: { id: true, name: true } },
          parentVersion: { select: { id: true, version: true, commitHash: true } }
        },
        orderBy: { version: 'desc' },
        take: input.limit + 1,
        cursor: input.cursor ? { id: input.cursor } : undefined
      })

      let nextCursor: string | undefined = undefined
      if (versions.length > input.limit) {
        const nextItem = versions.pop()
        nextCursor = nextItem!.id
      }

      return { versions, nextCursor }
    }),
})
