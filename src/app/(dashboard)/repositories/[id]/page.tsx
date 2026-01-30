import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, GitBranch, FileText, Users, Settings } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { notFound } from 'next/navigation'
import { RepositoryClient } from './repository-client'

interface RepositoryPageProps {
  params: Promise<{ id: string }>
}

export default async function RepositoryPage({ params }: RepositoryPageProps) {
  const session = await auth()
  
  if (!session?.user) {
    redirect('/login')
  }

  const { id } = await params

  const repository = await prisma.repository.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, image: true } },
      branches: {
        include: {
          _count: { select: { pullRequestsAsSource: true } }
        }
      },
      documents: {
        include: {
          author: { select: { id: true, name: true, image: true } },
          _count: { select: { versions: true, comments: true } }
        },
        orderBy: { updatedAt: 'desc' }
      },
      collaborators: {
        include: {
          user: { select: { id: true, name: true, image: true } }
        }
      }
    }
  })

  if (!repository) {
    notFound()
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center space-x-2 text-gray-500">
            <Link href="/repositories" className="hover:underline">
              Repositories
            </Link>
            <span>/</span>
            <span>{repository.name}</span>
          </div>
          <h1 className="text-3xl font-bold mt-2">{repository.name}</h1>
          {repository.description && (
            <p className="text-gray-500 mt-1">{repository.description}</p>
          )}
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline">
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Button>
          <RepositoryClient repositoryId={repository.id} />
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="flex items-center space-x-4 p-4">
            <FileText className="h-8 w-8 text-blue-600" />
            <div>
              <p className="text-2xl font-bold">{repository.documents.length}</p>
              <p className="text-sm text-gray-500">Documents</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center space-x-4 p-4">
            <GitBranch className="h-8 w-8 text-green-600" />
            <div>
              <p className="text-2xl font-bold">{repository.branches.length}</p>
              <p className="text-sm text-gray-500">Branches</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center space-x-4 p-4">
            <Users className="h-8 w-8 text-purple-600" />
            <div>
              <p className="text-2xl font-bold">{repository.collaborators.length + 1}</p>
              <p className="text-sm text-gray-500">Collaborators</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="documents" className="space-y-4">
        <TabsList>
          <TabsTrigger value="documents">
            <FileText className="h-4 w-4 mr-2" />
            Documents
          </TabsTrigger>
          <TabsTrigger value="branches">
            <GitBranch className="h-4 w-4 mr-2" />
            Branches
          </TabsTrigger>
          <TabsTrigger value="collaborators">
            <Users className="h-4 w-4 mr-2" />
            Collaborators
          </TabsTrigger>
        </TabsList>

        <TabsContent value="documents">
          <Card>
            <CardHeader>
              <CardTitle>Documents</CardTitle>
              <CardDescription>
                Manage your documents in this repository
              </CardDescription>
            </CardHeader>
            <CardContent>
              {repository.documents.length === 0 ? (
                <div className="text-center py-8">
                  <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium">No documents yet</h3>
                  <p className="text-gray-500 mb-4">Upload your first DOCX document</p>
                  <RepositoryClient repositoryId={repository.id} />
                </div>
              ) : (
                <div className="divide-y">
                  {repository.documents.map((doc) => (
                    <div 
                      key={doc.id}
                      className="flex items-center justify-between py-4"
                    >
                      <div className="flex items-center space-x-4">
                        <div className="p-2 bg-blue-100 rounded-lg">
                          <FileText className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="font-medium">{doc.title}</p>
                          <p className="text-sm text-gray-500">
                            Updated {new Date(doc.updatedAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-4">
                        <div className="text-sm text-gray-500">
                          {doc._count.versions} versions
                        </div>
                        <div className="text-sm text-gray-500">
                          {doc._count.comments} comments
                        </div>
                        {doc.author && (
                          <div className="flex items-center space-x-2">
                            {doc.author.image ? (
                              <img 
                                src={doc.author.image} 
                                alt={doc.author.name || ''}
                                className="h-6 w-6 rounded-full"
                              />
                            ) : (
                              <div className="h-6 w-6 rounded-full bg-gray-200" />
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="branches">
          <Card>
            <CardHeader>
              <CardTitle>Branches</CardTitle>
              <CardDescription>
                Manage branches for version control
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {repository.branches.map((branch) => (
                  <div 
                    key={branch.id}
                    className="flex items-center justify-between py-3"
                  >
                    <div className="flex items-center space-x-3">
                      <GitBranch className="h-5 w-5 text-gray-400" />
                      <div>
                        <div className="flex items-center space-x-2">
                          <p className="font-medium">{branch.name}</p>
                          {branch.isDefault && (
                            <span className="px-2 py-0.5 text-xs bg-green-100 text-green-800 rounded">
                              default
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-500">
                          {branch._count.pullRequestsAsSource} open PRs
                        </p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm">
                      View
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="collaborators">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Collaborators</CardTitle>
                <CardDescription>
                  Manage access to this repository
                </CardDescription>
              </div>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-2" />
                Add Collaborator
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Owner */}
                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center space-x-3">
                    {repository.owner.image ? (
                      <img 
                        src={repository.owner.image} 
                        alt={repository.owner.name || ''}
                        className="h-8 w-8 rounded-full"
                      />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-gray-200" />
                    )}
                    <div>
                      <p className="font-medium">{repository.owner.name || repository.owner.email}</p>
                      <p className="text-sm text-gray-500">Owner</p>
                    </div>
                  </div>
                </div>
                {/* Collaborators */}
                {repository.collaborators.map((collab) => (
                  <div 
                    key={collab.id}
                    className="flex items-center justify-between py-2"
                  >
                    <div className="flex items-center space-x-3">
                      {collab.user.image ? (
                        <img 
                          src={collab.user.image} 
                          alt={collab.user.name || ''}
                          className="h-8 w-8 rounded-full"
                        />
                      ) : (
                        <div className="h-8 w-8 rounded-full bg-gray-200" />
                      )}
                      <div>
                        <p className="font-medium">{collab.user.name || collab.user.email}</p>
                        <p className="text-sm text-gray-500 capitalize">{collab.role}</p>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" className="text-red-600">
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
