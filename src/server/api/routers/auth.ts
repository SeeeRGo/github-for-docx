import { z } from 'zod'
import { createTRPCRouter, publicProcedure } from '../trpc'

export const authRouter = createTRPCRouter({
  getSession: publicProcedure.query(({ ctx }) => {
    return ctx.session
  }),
})
