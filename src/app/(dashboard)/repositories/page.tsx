import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Plus, GitBranch, Users, FileText } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export default async function RepositoriesPage() {
  const session = await auth()
  
  if (!session?.user) {
    redirect('/login')
  }

  const repositories = await prisma.repository.findMany({
    where: {
      OR: [
        { ownerId: session.user.id },
        { collaborators: { some: { userId: session.user.id } } }
      ]
    },
    include: {
      owner: { select: { id: true, name: true, image: true } },
      _count: { select: { documents: true, collaborators: true } }
    },
    orderBy: { updatedAt: 'desc' }
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Repositories</h1>
          <p className="text-gray-500">Manage your document repositories</p>
        </div>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          New Repository
        </Button>
      </div>

      {repositories.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <FileText className="h-12 w-12 text-gray-400 mb-4" />
            <h3 className="text-lg font-medium">No repositories yet</h3>
            <p className="text-gray-500 mb-4">Create your first repository to start collaborating</p>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Create Repository
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {repositories.map((repo) => (
            <Link key={repo.id} href={`/repositories/${repo.id}`}>
              <Card className="hover:shadow-md transition-shadow cursor-pointer">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <GitBranch className="h-5 w-5 text-blue-600" />
                    <span>{repo.name}</span>
                  </CardTitle>
                  <CardDescription>
                    {repo.description || 'No description'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center space-x-4 text-sm text-gray-500">
                    <div className="flex items-center">
                      <FileText className="h-4 w-4 mr-1" />
                      {repo._count.documents} documents
                    </div>
                    <div className="flex items-center">
                      <Users className="h-4 w-4 mr-1" />
                      {repo._count.collaborators + 1} members
                    </div>
                  </div>
                  {repo.owner && (
                    <div className="mt-4 flex items-center space-x-2">
                      {repo.owner.image ? (
                        <img 
                          src={repo.owner.image} 
                          alt={repo.owner.name || ''}
                          className="h-6 w-6 rounded-full"
                        />
                      ) : (
                        <div className="h-6 w-6 rounded-full bg-gray-200" />
                      )}
                      <span className="text-sm text-gray-500">
                        {repo.owner.name || repo.owner.email}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
