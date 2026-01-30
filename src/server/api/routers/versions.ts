import { z } from 'zod'
import { createTRPCRouter, publicProcedure } from '../trpc'

export const versionsRouter = createTRPCRouter({
  list: publicProcedure
    .input(z.object({ documentId: z.string() }))
    .query(async ({ input }) => {
      // TODO: Implement version listing
      return []
    }),
  
  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      // TODO: Implement get version by id
      return null
    }),
})
