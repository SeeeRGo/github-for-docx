import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { protectedProcedure, createTRPCRouter } from '../trpc'

export const repositoriesRouter = createTRPCRouter({
  list: protectedProcedure
    .input(z.object({ userId: z.string().optional() }))
    .query(async ({ ctx, input }) => {
      const repositories = await ctx.prisma.repository.findMany({
        where: input.userId 
          ? { ownerId: input.userId }
          : {
              OR: [
                { ownerId: ctx.session.user.id },
                { collaborators: { some: { userId: ctx.session.user.id } } }
              ]
            }
        },
        include: {
          owner: { select: { id: true, name: true, image: true } },
          documents: { select: { id: true } },
          branches: { select: { id: true, name: true, isDefault: true } },
          collaborators: { select: { id: true, role: true, user: { select: { id: true, name: true, image: true } } } },
          _count: { select: { documents: true, collaborators: true } }
        },
        orderBy: { updatedAt: 'desc' }
      })
      return repositories
    }),
  
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const repository = await ctx.prisma.repository.findUnique({
        where: { id: input.id },
        include: {
          owner: { select: { id: true, name: true, image: true } },
          documents: {
            include: {
              author: { select: { id: true, name: true, image: true } },
              _count: { select: { versions: true, comments: true } }
            }
          },
          branches: {
            include: {
              _count: { select: { pullRequests: true } }
            }
          },
          collaborators: {
            include: {
              user: { select: { id: true, name: true, image: true } }
            }
          }
        }
      })

      if (!repository) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Repository not found' })
      }

      return repository
    }),
  
  create: protectedProcedure
    .input(z.object({
      name: z.string().min(1).max(100),
      description: z.string().max(500).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const repository = await ctx.prisma.repository.create({
        data: {
          name: input.name,
          description: input.description,
          ownerId: ctx.session.user.id,
          branches: {
            create: {
              name: 'main',
              isDefault: true,
            }
          }
        },
        include: {
          owner: { select: { id: true, name: true, image: true } },
          branches: true
        }
      })

      return repository
    }),

  update: protectedProcedure
    .input(z.object({
      id: z.string(),
      name: z.string().min(1).max(100).optional(),
      description: z.string().max(500).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      const existing = await ctx.prisma.repository.findUnique({
        where: { id },
        select: { ownerId: true }
      })

      if (!existing || existing.ownerId !== ctx.session.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to update this repository' })
      }

      return ctx.prisma.repository.update({
        where: { id },
        data,
        include: { owner: { select: { id: true, name: true, image: true } } }
      })
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.prisma.repository.findUnique({
        where: { id: input.id },
        select: { ownerId: true }
      })

      if (!existing || existing.ownerId !== ctx.session.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to delete this repository' })
      }

      await ctx.prisma.repository.delete({ where: { id: input.id } })
      return { success: true }
    }),

  addCollaborator: protectedProcedure
    .input(z.object({
      repositoryId: z.string(),
      userId: z.string(),
      role: z.enum(['owner', 'admin', 'write', 'read']),
    }))
    .mutation(async ({ ctx, input }) => {
      const repository = await ctx.prisma.repository.findUnique({
        where: { id: input.repositoryId },
        include: { collaborators: true }
      })

      if (!repository) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Repository not found' })
      }

      const isOwner = repository.ownerId === ctx.session.user.id
      const isAdmin = repository.collaborators.some(
        (c: { userId: string; role: string }) => c.userId === ctx.session.user.id && ['owner', 'admin'].includes(c.role)
      )

      if (!isOwner && !isAdmin) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to add collaborators' })
      }

      return ctx.prisma.repositoryCollaborator.upsert({
        where: {
          repositoryId_userId: {
            repositoryId: input.repositoryId,
            userId: input.userId
          }
        },
        update: { role: input.role },
        create: input
      })
    }),

  removeCollaborator: protectedProcedure
    .input(z.object({
      repositoryId: z.string(),
      userId: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      const repository = await ctx.prisma.repository.findUnique({
        where: { id: input.repositoryId },
        select: { ownerId: true, collaborators: true }
      })

      if (!repository) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Repository not found' })
      }

      if (input.userId === repository.ownerId) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot remove repository owner' })
      }

      const isOwner = repository.ownerId === ctx.session.user.id
      const isSelf = input.userId === ctx.session.user.id
      const isAdmin = repository.collaborators.some(
        (c: { userId: string; role: string }) => c.userId === ctx.session.user.id && ['owner', 'admin'].includes(c.role)
      )

      if (!isOwner && !isAdmin && !isSelf) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Not authorized to remove collaborators' })
      }

      await ctx.prisma.repositoryCollaborator.delete({
        where: {
          repositoryId_userId: input
        }
      })

      return { success: true }
    }),
})
