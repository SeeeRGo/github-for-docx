import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl font-bold mb-4 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            GitHub-like DOCX Collaboration Platform
          </h1>
          <p className="text-xl text-muted-foreground mb-12">
            Version control, pull requests, and code review workflows for Microsoft Word documents
          </p>

          <div className="grid md:grid-cols-3 gap-6 mb-12">
            <Card>
              <CardHeader>
                <CardTitle>Version History</CardTitle>
                <CardDescription>
                  Track every change to documents with full diff visualization
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Never lose a document version again. See exactly what changed between any two versions.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pull Requests</CardTitle>
                <CardDescription>
                  Propose changes, request reviews, and merge with approval workflows
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Collaborate on document changes through structured review processes.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Comments & Resolutions</CardTitle>
                <CardDescription>
                  Inline and general comments with threaded discussions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Discuss specific sections of documents and track comment resolution.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button size="lg">
              <Link href="/dashboard">Get Started</Link>
            </Button>
            <Button size="lg" variant="outline">
              <Link href="/docs">Documentation</Link>
            </Button>
          </div>

          <div className="mt-16 text-sm text-muted-foreground">
            <p className="mb-2">
              <strong>Note:</strong> This is a work-in-progress implementation. 
              Many features are still being developed.
            </p>
            <p>
              Current implementation status:
            </p>
            <ul className="list-disc list-inside mt-2 space-y-1 text-left inline-block">
              <li>✓ Project structure and folder organization</li>
              <li>✓ Prisma schema for all models</li>
              <li>✓ Type definitions</li>
              <li>✓ Utility functions</li>
              <li>✓ Basic UI components</li>
              <li>○ tRPC configuration (needs package installation)</li>
              <li>○ Database migrations (needs Prisma installation)</li>
              <li>○ Authentication (needs NextAuth installation)</li>
              <li>○ Document parser service</li>
              <li>○ Diff generator service</li>
              <li>○ Pull request system</li>
              <li>○ Comment system</li>
              <li>○ Diff visualization components</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
