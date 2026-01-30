import { createTRPCRouter } from '@trpc/server'
import { authRouter } from './routers/auth'
import { repositoriesRouter } from './routers/repositories'
import { documentsRouter } from './routers/documents'
import { branchesRouter } from './routers/branches'
import { versionsRouter } from './routers/versions'
import { pullRequestsRouter } from './routers/pull-requests'
import { reviewsRouter } from './routers/reviews'
import { commentsRouter } from './routers/comments'

export const appRouter = createTRPCRouter({
  auth: authRouter,
  repositories: repositoriesRouter,
  documents: documentsRouter,
  branches: branchesRouter,
  versions: versionsRouter,
  pullRequests: pullRequestsRouter,
  reviews: reviewsRouter,
  comments: commentsRouter,
})

export type AppRouter = typeof appRouter
