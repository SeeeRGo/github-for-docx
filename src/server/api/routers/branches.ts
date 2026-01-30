import { z } from 'zod'
import { createTRPCRouter, publicProcedure } from '../trpc'

export const branchesRouter = createTRPCRouter({
  list: publicProcedure
    .input(z.object({ repositoryId: z.string() }))
    .query(async ({ input }) => {
      // TODO: Implement branch listing
      return []
    }),
  
  create: publicProcedure
    .input(z.object({
      repositoryId: z.string(),
      name: z.string().min(1),
    }))
    .mutation(async ({ input }) => {
      // TODO: Implement branch creation
      return null
    }),
})
