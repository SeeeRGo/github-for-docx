import { z } from 'zod'
import { createTRPCRouter, publicProcedure } from '../trpc'

export const commentsRouter = createTRPCRouter({
  getByDocument: publicProcedure
    .input(z.object({ documentId: z.string() }))
    .query(async ({ input }) => {
      // TODO: Implement get comments by document
      return []
    }),
  
  create: publicProcedure
    .input(z.object({
      documentId: z.string(),
      content: z.string().min(1),
      pullRequestId: z.string().optional(),
      parentCommentId: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      // TODO: Implement comment creation
      return null
    }),
})
