import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { computeDiff } from '@/lib/diff'
import { protectedProcedure, createTRPCRouter } from '../trpc'

export const versionsRouter = createTRPCRouter({
  list: protectedProcedure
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

  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const version = await ctx.prisma.documentVersion.findUnique({
        where: { id: input.id },
        include: {
          document: true,
          author: { select: { id: true, name: true, image: true } },
          branch: { select: { id: true, name: true } },
          parentVersion: { select: { id: true, version: true, commitHash: true } }
        }
      })

      if (!version) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Version not found' })
      }

      return version
    }),

  compare: protectedProcedure
    .input(z.object({
      version1Id: z.string(),
      version2Id: z.string()
    }))
    .query(async ({ ctx, input }) => {
      const [version1, version2] = await Promise.all([
        ctx.prisma.documentVersion.findUnique({
          where: { id: input.version1Id },
          include: {
            author: { select: { id: true, name: true, image: true } },
            branch: { select: { id: true, name: true } }
          }
        }),
        ctx.prisma.documentVersion.findUnique({
          where: { id: input.version2Id },
          include: {
            author: { select: { id: true, name: true, image: true } },
            branch: { select: { id: true, name: true } }
          }
        })
      ])

      if (!version1 || !version2) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'One or both versions not found' })
      }

      if (version1.documentId !== version2.documentId) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Versions belong to different documents' })
      }

      // In production, fetch actual file content from storage
      // For now, use placeholder content
      const content1 = version1.content || `Version ${version1.version} content`
      const content2 = version2.content || `Version ${version2.version} content`

      const diff = computeDiff(content1, content2)

      return {
        version1: {
          id: version1.id,
          version: version1.version,
          commitMessage: version1.commitMessage,
          author: version1.author,
          createdAt: version1.createdAt,
          branch: version1.branch
        },
        version2: {
          id: version2.id,
          version: version2.version,
          commitMessage: version2.commitMessage,
          author: version2.author,
          createdAt: version2.createdAt,
          branch: version2.branch
        },
        diff
      }
    }),

  create: protectedProcedure
    .input(z.object({
      documentId: z.string(),
      branchId: z.string(),
      commitMessage: z.string().min(1).max(500),
      content: z.string().optional(), // Document content
      parentVersionId: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const document = await ctx.prisma.document.findUnique({
        where: { id: input.documentId },
        include: { 
          repository: { include: { collaborators: true } },
          versions: { orderBy: { version: 'desc' }, take: 1 }
        }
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
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to create versions' })
      }

      const nextVersion = (document.versions[0]?.version ?? 0) + 1

      const version = await ctx.prisma.documentVersion.create({
        data: {
          documentId: input.documentId,
          branchId: input.branchId,
          version: nextVersion,
          commitHash: `v${nextVersion}_${Date.now().toString(36)}`,
          commitMessage: input.commitMessage,
          authorId: ctx.session.user.id,
          content: input.content,
          parentVersionId: input.parentVersionId,
          filePath: `/uploads/${document.repositoryId}/${document.id}/v${nextVersion}.docx`
        },
        include: {
          author: { select: { id: true, name: true, image: true } },
          branch: { select: { id: true, name: true } }
        }
      })

      return version
    }),

  rollback: protectedProcedure
    .input(z.object({
      documentId: z.string(),
      versionId: z.string()
    }))
    .mutation(async ({ ctx, input }) => {
      const document = await ctx.prisma.document.findUnique({
        where: { id: input.documentId },
        include: { 
          repository: { include: { collaborators: true } },
          versions: { orderBy: { version: 'desc' }, take: 1 }
        }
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
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to rollback' })
      }

      const targetVersion = await ctx.prisma.documentVersion.findUnique({
        where: { id: input.versionId }
      })

      if (!targetVersion || targetVersion.documentId !== input.documentId) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Version not found' })
      }

      const nextVersion = (document.versions[0]?.version ?? 0) + 1

      const version = await ctx.prisma.documentVersion.create({
        data: {
          documentId: input.documentId,
          branchId: targetVersion.branchId,
          version: nextVersion,
          commitHash: `v${nextVersion}_${Date.now().toString(36)}`,
          commitMessage: `Rollback to version ${targetVersion.version}`,
          authorId: ctx.session.user.id,
          content: targetVersion.content,
          parentVersionId: targetVersion.id,
          filePath: `/uploads/${document.repositoryId}/${document.id}/v${nextVersion}.docx`
        },
        include: {
          author: { select: { id: true, name: true, image: true } },
          branch: { select: { id: true, name: true } }
        }
      })

      return version
    })
})
