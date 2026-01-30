import { z } from 'zod'
import { createTRPCRouter, publicProcedure } from '../trpc'

export const documentsRouter = createTRPCRouter({
  list: publicProcedure
    .input(z.object({ repositoryId: z.string() }))
    .query(async ({ input }) => {
      // TODO: Implement document listing
      return []
    }),
  
  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      // TODO: Implement get document by id
      return null
    }),
  
  create: publicProcedure
    .input(z.object({
      repositoryId: z.string(),
      title: z.string().min(1),
      description: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      // TODO: Implement document creation
      return null
    }),
})
