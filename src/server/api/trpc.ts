import { fetchRequestHandler } from '@trpc/server/adapters/next'
import { type NextRequest } from 'next/server'
import { appRouter } from './root'
import { createContext } from './context'

const handler = (req: NextRequest) =>
  fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: () => createContext({}),
  })

export { handler as GET, handler as POST }
