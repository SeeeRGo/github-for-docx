import { type CreateNextContextOptions } from '@trpc/server/adapters/next'
import { type Session } from 'next-auth'
import { getServerSession } from '@/lib/auth'

export type CreateContextOptions = CreateNextContextOptions

export type Context = {
  session: Session | null
}

export async function createContext(_opts: CreateContextOptions): Promise<Context> {
  const session = await getServerSession()
  return {
    session,
  }
}
