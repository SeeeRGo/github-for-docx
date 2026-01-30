import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { GitPullRequest, GitBranch, FileText } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export default async function PullRequestsPage() {
  const session = await auth()
  
  if (!session?.user) {
    redirect('/login')
  }

  const pullRequests = await prisma.pullRequest.findMany({
    where: {
      OR: [
        { authorId: session.user.id },
        { reviews: { some: { reviewerId: session.user.id } } }
      ]
    },
    include: {
      author: { select: { id: true, name: true, image: true } },
      document: { select: { id: true, title: true } },
      sourceBranch: { select: { id: true, name: true } },
      targetBranch: { select: { id: true, name: true } },
      _count: { select: { reviews: true, comments: true } }
    },
    orderBy: { createdAt: 'desc' }
  })

  const openPRs = pullRequests.filter(pr => pr.status === 'open')
  const closedPRs = pullRequests.filter(pr => pr.status === 'merged' || pr.status === 'closed')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Pull Requests</h1>
          <p className="text-gray-500">Review and manage document changes</p>
        </div>
        <Button>
          <GitPullRequest className="h-4 w-4 mr-2" />
          New Pull Request
        </Button>
      </div>

      {pullRequests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <GitPullRequest className="h-12 w-12 text-gray-400 mb-4" />
            <h3 className="text-lg font-medium">No pull requests yet</h3>
            <p className="text-gray-500 mb-4">
              Create a pull request to propose changes to a document
            </p>
            <Button>
              <GitPullRequest className="h-4 w-4 mr-2" />
              Create Pull Request
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Open PRs */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <GitPullRequest className="h-5 w-5 text-green-600" />
                <span>Open ({openPRs.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {openPRs.length === 0 ? (
                <p className="text-gray-500 text-center py-4">No open pull requests</p>
              ) : (
                <div className="divide-y">
                  {openPRs.map((pr) => (
                    <Link 
                      key={pr.id} 
                      href={`/pull-requests/${pr.id}`}
                      className="flex items-center justify-between py-4 hover:bg-gray-50 px-2 rounded-lg"
                    >
                      <div className="flex items-start space-x-4">
                        <GitPullRequest className="h-5 w-5 text-green-600 mt-1" />
                        <div>
                          <p className="font-medium">{pr.title}</p>
                          <div className="flex items-center space-x-2 text-sm text-gray-500 mt-1">
                            <span className="flex items-center">
                              <FileText className="h-4 w-4 mr-1" />
                              {pr.document.title}
                            </span>
                            <span className="flex items-center">
                              <GitBranch className="h-4 w-4 mr-1" />
                              {pr.sourceBranch.name} → {pr.targetBranch.name}
                            </span>
                            <span>
                              #{pr.id.slice(-4)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-4">
                        <div className="text-sm text-gray-500">
                          {pr._count.reviews} reviews
                        </div>
                        <div className="text-sm text-gray-500">
                          {pr._count.comments} comments
                        </div>
                        {pr.author && (
                          <div className="flex items-center space-x-2">
                            {pr.author.image ? (
                              <img 
                                src={pr.author.image} 
                                alt={pr.author.name || ''}
                                className="h-6 w-6 rounded-full"
                              />
                            ) : (
                              <div className="h-6 w-6 rounded-full bg-gray-200" />
                            )}
                          </div>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Closed PRs */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <GitPullRequest className="h-5 w-5 text-gray-600" />
                <span>Closed ({closedPRs.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {closedPRs.length === 0 ? (
                <p className="text-gray-500 text-center py-4">No closed pull requests</p>
              ) : (
                <div className="divide-y">
                  {closedPRs.map((pr) => (
                    <Link 
                      key={pr.id} 
                      href={`/pull-requests/${pr.id}`}
                      className="flex items-center justify-between py-4 hover:bg-gray-50 px-2 rounded-lg opacity-75"
                    >
                      <div className="flex items-start space-x-4">
                        <GitPullRequest className="h-5 w-5 text-gray-400 mt-1" />
                        <div>
                          <p className="font-medium">{pr.title}</p>
                          <div className="flex items-center space-x-2 text-sm text-gray-500 mt-1">
                            <span className="flex items-center">
                              <FileText className="h-4 w-4 mr-1" />
                              {pr.document.title}
                            </span>
                            <span>
                              {pr.status === 'merged' ? 'merged' : 'closed'} {new Date(pr.mergedAt || pr.closedAt!).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
