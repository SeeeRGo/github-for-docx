import { type FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function createContext(opts: FetchCreateContextFnOptions) {
  const session = await auth()

  return {
    session,
    prisma,
    ...opts,
  }
}

export type Context = Awaited<ReturnType<typeof createContext>>
