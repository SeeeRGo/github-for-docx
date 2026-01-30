import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { DiffViewer } from '@/components/documents/diff-viewer'
import { 
  GitPullRequest, 
  GitBranch, 
  FileText, 
  Check, 
  X, 
  MessageSquare,
  Clock,
  User
} from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { notFound } from 'next/navigation'

interface PRPageProps {
  params: Promise<{ id: string }>
}

export default async function PRPage({ params }: PRPageProps) {
  const session = await auth()
  
  if (!session?.user) {
    redirect('/login')
  }

  const { id } = await params

  const pullRequest = await prisma.pullRequest.findUnique({
    where: { id },
    include: {
      author: { select: { id: true, name: true, image: true } },
      document: {
        include: {
          repository: { select: { id: true, name: true } }
        }
      },
      sourceBranch: { select: { id: true, name: true } },
      targetBranch: { select: { id: true, name: true } },
      reviews: {
        include: {
          reviewer: { select: { id: true, name: true, image: true } }
        }
      },
      comments: {
        include: {
          author: { select: { id: true, name: true, image: true } },
          replies: {
            include: {
              author: { select: { id: true, name: true, image: true } }
            }
          }
        },
        where: { parentCommentId: null },
        orderBy: { createdAt: 'asc' }
      }
    }
  })

  if (!pullRequest) {
    notFound()
  }

  // Calculate review stats
  const approvedCount = pullRequest.reviews.filter(r => r.status === 'approved').length
  const changesRequestedCount = pullRequest.reviews.filter(r => r.status === 'changes_requested').length
  const canMerge = approvedCount > 0 && pullRequest.status === 'open'

  // Mock diff data (would be computed from actual document versions)
  const mockDiff: Array<{
    type: 'unchanged' | 'added' | 'removed'
    content: string
    lineNumber: { old?: number; new?: number }
  }> = [
    { type: 'unchanged', content: 'Document Title', lineNumber: { old: 1, new: 1 } },
    { type: 'added', content: '====================', lineNumber: { new: 2 } },
    { type: 'unchanged', content: '', lineNumber: { old: 2, new: 3 } },
    { type: 'unchanged', content: 'Introduction', lineNumber: { old: 3, new: 4 } },
    { type: 'unchanged', content: 'This is the introduction section of the document.', lineNumber: { old: 4, new: 5 } },
    { type: 'removed', content: 'Old content that was removed.', lineNumber: { old: 5 } },
    { type: 'added', content: 'New content that was added.', lineNumber: { new: 6 } },
    { type: 'unchanged', content: '', lineNumber: { old: 6, new: 7 } },
    { type: 'unchanged', content: 'Conclusion', lineNumber: { old: 7, new: 8 } },
    { type: 'unchanged', content: 'This document has been updated with the latest changes.', lineNumber: { old: 8, new: 9 } },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-start space-x-4">
          <GitPullRequest className={`h-8 w-8 mt-1 ${pullRequest.status === 'open' ? 'text-green-600' : 'text-gray-400'}`} />
          <div>
            <h1 className="text-2xl font-bold">{pullRequest.title}</h1>
            <div className="flex items-center space-x-2 mt-1 text-sm text-gray-500">
              <Badge variant={pullRequest.status === 'open' ? 'success' : 'default'}>
                {pullRequest.status}
              </Badge>
              <span className="flex items-center">
                <User className="h-4 w-4 mr-1" />
                {pullRequest.author.name || pullRequest.author.email}
              </span>
              <span className="flex items-center">
                <Clock className="h-4 w-4 mr-1" />
                {new Date(pullRequest.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          {pullRequest.status === 'open' && (
            <>
              <Link href={`/repositories/${pullRequest.document.repositoryId}`}>
                <Button variant="outline">
                  <FileText className="h-4 w-4 mr-2" />
                  View Document
                </Button>
              </Link>
              <Button variant="outline">
                <MessageSquare className="h-4 w-4 mr-2" />
                Add Comment
              </Button>
              <Button disabled={!canMerge} variant="default">
                <Check className="h-4 w-4 mr-2" />
                Merge PR
              </Button>
            </>
          )}
        </div>
      </div>

      {/* PR Info */}
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-6">
              <div>
                <p className="text-sm text-gray-500">Source</p>
                <div className="flex items-center space-x-2">
                  <GitBranch className="h-4 w-4 text-gray-400" />
                  <span className="font-medium">{pullRequest.sourceBranch.name}</span>
                </div>
              </div>
              <ArrowRight className="h-5 w-5 text-gray-400" />
              <div>
                <p className="text-sm text-gray-500">Target</p>
                <div className="flex items-center space-x-2">
                  <GitBranch className="h-4 w-4 text-gray-400" />
                  <span className="font-medium">{pullRequest.targetBranch.name}</span>
                </div>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              <div className="text-center">
                <p className="text-2xl font-bold text-green-600">{approvedCount}</p>
                <p className="text-xs text-gray-500">Approved</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-yellow-600">{changesRequestedCount}</p>
                <p className="text-xs text-gray-500">Changes Requested</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold">{pullRequest.comments.length}</p>
                <p className="text-xs text-gray-500">Comments</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="diff" className="space-y-4">
        <TabsList>
          <TabsTrigger value="diff">Changes</TabsTrigger>
          <TabsTrigger value="conversation">Conversation ({pullRequest.comments.length})</TabsTrigger>
          <TabsTrigger value="reviews">Reviews ({pullRequest.reviews.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="diff">
          <DiffViewer
            version1={{
              id: pullRequest.sourceBranchId,
              version: 1,
              commitMessage: 'Source branch',
              author: pullRequest.author,
              createdAt: pullRequest.createdAt
            }}
            version2={{
              id: pullRequest.targetBranchId,
              version: 2,
              commitMessage: 'Target branch',
              author: pullRequest.author,
              createdAt: new Date()
            }}
            diff={mockDiff}
          />
        </TabsContent>

        <TabsContent value="conversation">
          <Card>
            <CardHeader>
              <CardTitle>Comments</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Comment Input */}
              <div className="flex space-x-4 mb-6">
                <div className="h-8 w-8 rounded-full bg-gray-200" />
                <div className="flex-1">
                  <Input placeholder="Leave a comment..." className="mb-2" />
                  <Button size="sm">Comment</Button>
                </div>
              </div>

              {/* Comments List */}
              <div className="space-y-4">
                {pullRequest.comments.map((comment) => (
                  <div key={comment.id} className="border rounded-lg p-4">
                    <div className="flex items-center space-x-2 mb-2">
                      {comment.author.image ? (
                        <img 
                          src={comment.author.image} 
                          alt={comment.author.name || ''}
                          className="h-6 w-6 rounded-full"
                        />
                      ) : (
                        <div className="h-6 w-6 rounded-full bg-gray-200" />
                      )}
                      <span className="font-medium">{comment.author.name}</span>
                      <span className="text-sm text-gray-500">
                        {new Date(comment.createdAt).toLocaleDateString()}
                      </span>
                      {comment.resolved && (
                        <Badge variant="success" className="ml-2">Resolved</Badge>
                      )}
                    </div>
                    <p className="text-gray-700">{comment.content}</p>

                    {/* Replies */}
                    {comment.replies.length > 0 && (
                      <div className="mt-4 pl-4 border-l-2 space-y-3">
                        {comment.replies.map((reply) => (
                          <div key={reply.id} className="flex items-start space-x-2">
                            {reply.author.image ? (
                              <img 
                                src={reply.author.image} 
                                alt={reply.author.name || ''}
                                className="h-5 w-5 rounded-full mt-1"
                              />
                            ) : (
                              <div className="h-5 w-5 rounded-full bg-gray-200 mt-1" />
                            )}
                            <div>
                              <div className="flex items-center space-x-2">
                                <span className="font-medium text-sm">{reply.author.name}</span>
                                <span className="text-xs text-gray-500">
                                  {new Date(reply.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                              <p className="text-sm text-gray-700">{reply.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reviews">
          <Card>
            <CardHeader>
              <CardTitle>Reviews</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {pullRequest.reviews.map((review) => (
                  <div key={review.id} className="flex items-start space-x-4 p-4 border rounded-lg">
                    {review.reviewer.image ? (
                      <img 
                        src={review.reviewer.image} 
                        alt={review.reviewer.name || ''}
                        className="h-10 w-10 rounded-full"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-gray-200" />
                    )}
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-medium">{review.reviewer.name}</span>
                          <span className="text-gray-500 ml-2">
                            {new Date(review.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <Badge 
                          variant={
                            review.status === 'approved' ? 'success' :
                            review.status === 'changes_requested' ? 'warning' : 'default'
                          }
                        >
                          {review.status.replace('_', ' ')}
                        </Badge>
                      </div>
                      {review.body && (
                        <p className="mt-2 text-gray-700">{review.body}</p>
                      )}
                    </div>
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

function ArrowRight({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
    </svg>
  )
}
