'use client'

import { useQuery } from "convex/react";
// @ts-ignore - Generated types will be available after running convex dev
import { api } from "../../../../../convex/_generated/api";
import { useParams } from "next/navigation";
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, GitBranch, FileText, Users, Settings } from 'lucide-react'
import Link from 'next/link'
import { RepositoryClient } from './repository-client'

export default function RepositoryPage() {
  const params = useParams();
  const id = params.id as string;

  const repository = useQuery(api.repositories.getById, { id });
  const documents = useQuery(api.documents.list, { repositoryId: id });
  const branches = useQuery(api.branches.list, { repositoryId: id });

  if (repository === undefined || documents === undefined || branches === undefined) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/4 mb-2"></div>
          <div className="h-4 bg-gray-200 rounded w-1/2"></div>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-4">
                <div className="h-8 bg-gray-200 rounded w-1/2"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!repository) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <h1 className="text-2xl font-bold">Repository not found</h1>
        <Link href="/repositories" className="text-blue-600 hover:underline mt-4">
          Back to repositories
        </Link>
      </div>
    );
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
          <RepositoryClient repositoryId={repository._id} />
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="flex items-center space-x-4 p-4">
            <FileText className="h-8 w-8 text-blue-600" />
            <div>
              <p className="text-2xl font-bold">{documents?.length || 0}</p>
              <p className="text-sm text-gray-500">Documents</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center space-x-4 p-4">
            <GitBranch className="h-8 w-8 text-green-600" />
            <div>
              <p className="text-2xl font-bold">{branches?.length || 0}</p>
              <p className="text-sm text-gray-500">Branches</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center space-x-4 p-4">
            <Users className="h-8 w-8 text-purple-600" />
            <div>
              <p className="text-2xl font-bold">1</p>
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
              {documents?.length === 0 ? (
                <div className="text-center py-8">
                  <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium">No documents yet</h3>
                  <p className="text-gray-500 mb-4">Upload your first DOCX document</p>
                  <RepositoryClient repositoryId={repository._id} />
                </div>
              ) : (
                <div className="divide-y">
                  {documents?.map((doc: any) => (
                    <div 
                      key={doc._id}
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
                {branches?.map((branch: any) => (
                  <div 
                    key={branch._id}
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
                {/* Owner placeholder */}
                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center space-x-3">
                    <div className="h-8 w-8 rounded-full bg-gray-200" />
                    <div>
                      <p className="font-medium">Owner</p>
                      <p className="text-sm text-gray-500">Owner</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
