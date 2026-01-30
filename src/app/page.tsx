import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { GitPullRequest, FileText, GitBranch, Users } from 'lucide-react'
import Link from 'next/link'

export default async function HomePage() {
  const session = await auth()
  
  if (!session?.user) {
    redirect('/login')
  }

  // Fetch user data for dashboard
  const [repositories, pullRequests, recentDocuments] = await Promise.all([
    prisma.repository.findMany({
      where: {
        OR: [
          { ownerId: session.user.id },
          { collaborators: { some: { userId: session.user.id } } }
        ]
      },
      include: {
        _count: { select: { documents: true } }
      },
      take: 5,
      orderBy: { updatedAt: 'desc' }
    }),
    prisma.pullRequest.findMany({
      where: {
        authorId: session.user.id,
        status: 'open'
      },
      include: {
        document: { select: { title: true } },
        sourceBranch: { select: { name: true } },
        targetBranch: { select: { name: true } }
      },
      take: 5,
      orderBy: { createdAt: 'desc' }
    }),
    prisma.document.findMany({
      where: {
        OR: [
          { authorId: session.user.id },
          { repository: { collaborators: { some: { userId: session.user.id } } } }
        ]
      },
      include: {
        author: { select: { name: true, image: true } },
        repository: { select: { name: true } }
      },
      take: 5,
      orderBy: { updatedAt: 'desc' }
    })
  ])

  const stats = [
    { label: 'Repositories', value: repositories.length, icon: GitBranch, color: 'text-blue-600' },
    { label: 'Open PRs', value: pullRequests.length, icon: GitPullRequest, color: 'text-green-600' },
    { label: 'Documents', value: recentDocuments.length, icon: FileText, color: 'text-purple-600' },
  ]

  return (
    <div className="space-y-8">
      {/* Welcome Section */}
      <div>
        <h1 className="text-3xl font-bold">
          Welcome back, {session.user.name?.split(' ')[0] || 'User'}!
        </h1>
        <p className="text-gray-500">Here's what's happening with your documents</p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-center space-x-4 p-6">
              <div className={`p-3 rounded-full bg-gray-100 ${stat.color}`}>
                <stat.icon className="h-6 w-6" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stat.value}</p>
                <p className="text-sm text-gray-500">{stat.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Repositories */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Repositories</CardTitle>
              <CardDescription>Your recently updated document collections</CardDescription>
            </div>
            <Link href="/repositories">
              <Button variant="outline" size="sm">View All</Button>
            </Link>
          </CardHeader>
          <CardContent>
            {repositories.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-500">No repositories yet</p>
                <Link href="/repositories">
                  <Button className="mt-2" size="sm">Create One</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {repositories.map((repo) => (
                  <Link 
                    key={repo.id} 
                    href={`/repositories/${repo.id}`}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50"
                  >
                    <div className="flex items-center space-x-3">
                      <GitBranch className="h-5 w-5 text-gray-400" />
                      <div>
                        <p className="font-medium">{repo.name}</p>
                        <p className="text-sm text-gray-500">
                          {repo._count.documents} documents
                        </p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Open Pull Requests */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Open Pull Requests</CardTitle>
              <CardDescription>Your pending reviews and contributions</CardDescription>
            </div>
            <Link href="/pull-requests">
              <Button variant="outline" size="sm">View All</Button>
            </Link>
          </CardHeader>
          <CardContent>
            {pullRequests.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-500">No open pull requests</p>
              </div>
            ) : (
              <div className="space-y-4">
                {pullRequests.map((pr) => (
                  <div 
                    key={pr.id}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50"
                  >
                    <div className="flex items-center space-x-3">
                      <GitPullRequest className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="font-medium truncate max-w-xs">{pr.title}</p>
                        <p className="text-sm text-gray-500">
                          {pr.sourceBranch.name} → {pr.targetBranch.name}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Common tasks to get started</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link href="/repositories">
            <Button variant="outline">
              <GitBranch className="h-4 w-4 mr-2" />
              New Repository
            </Button>
          </Link>
          <Link href="/documents">
            <Button variant="outline">
              <FileText className="h-4 w-4 mr-2" />
              Upload Document
            </Button>
          </Link>
          <Link href="/pull-requests">
            <Button variant="outline">
              <GitPullRequest className="h-4 w-4 mr-2" />
              Create Pull Request
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
