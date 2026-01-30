import { z } from 'zod'
import { createTRPCRouter, publicProcedure } from '../trpc'

export const reviewsRouter = createTRPCRouter({
  getByPullRequest: publicProcedure
    .input(z.object({ pullRequestId: z.string() }))
    .query(async ({ input }) => {
      // TODO: Implement get reviews by pull request
      return []
    }),
  
  submit: publicProcedure
    .input(z.object({
      pullRequestId: z.string(),
      status: z.enum(['approved', 'changes_requested', 'commented']),
      body: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      // TODO: Implement review submission
      return null
    }),
})
