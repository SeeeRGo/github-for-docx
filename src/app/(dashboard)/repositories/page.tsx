'use client'

import { useQuery } from "convex/react";
// @ts-ignore - Generated types will be available after running convex dev
import { api } from "../../../../convex/_generated/api";
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Plus, GitBranch, Users, FileText } from 'lucide-react'
import Link from 'next/link'

export default function RepositoriesPage() {
  const repositories = useQuery(api.repositories.list, {});

  if (repositories === undefined) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Repositories</h1>
            <p className="text-gray-500">Manage your document repositories</p>
          </div>
          <Button disabled>
            <Plus className="h-4 w-4 mr-2" />
            New Repository
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader>
                <div className="h-6 bg-gray-200 rounded w-3/4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </CardHeader>
              <CardContent>
                <div className="h-4 bg-gray-200 rounded w-full"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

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
          {repositories.map((repo: any) => (
            <Link key={repo._id} href={`/repositories/${repo._id}`}>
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
                      Documents
                    </div>
                    <div className="flex items-center">
                      <Users className="h-4 w-4 mr-1" />
                      Members
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
