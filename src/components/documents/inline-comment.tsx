'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { MessageSquare, X, Check, Reply } from 'lucide-react'

interface InlineCommentProps {
  comment: {
    id: string
    content: string
    author: { name: string; image?: string }
    createdAt: Date
    resolved?: boolean
    replies?: Array<{
      id: string
      content: string
      author: { name: string; image?: string }
      createdAt: Date
    }>
  }
  position: { top: number; left: number }
  onReply?: (commentId: string, content: string) => void
  onResolve?: (commentId: string) => void
  onClose?: () => void
}

export function InlineComment({
  comment,
  position,
  onReply,
  onResolve,
  onClose
}: InlineCommentProps) {
  const [isReplying, setIsReplying] = useState(false)
  const [replyContent, setReplyContent] = useState('')

  const handleReply = () => {
    if (replyContent.trim() && onReply) {
      onReply(comment.id, replyContent)
      setReplyContent('')
      setIsReplying(false)
    }
  }

  return (
    <Card 
      className="absolute w-80 shadow-lg z-50"
      style={{ top: position.top, left: position.left }}
    >
      <CardHeader className="flex flex-row items-center justify-between py-3 px-4">
        <div className="flex items-center space-x-2">
          {comment.author.image ? (
            <img 
              src={comment.author.image} 
              alt={comment.author.name}
              className="h-6 w-6 rounded-full"
            />
          ) : (
            <div className="h-6 w-6 rounded-full bg-gray-200" />
          )}
          <span className="font-medium text-sm">{comment.author.name}</span>
          {comment.resolved && (
            <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded">
              Resolved
            </span>
          )}
        </div>
        <div className="flex items-center space-x-1">
          {!comment.resolved && onResolve && (
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-7 w-7"
              onClick={() => onResolve(comment.id)}
            >
              <Check className="h-4 w-4 text-green-600" />
            </Button>
          )}
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-7 w-7"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="px-4 pb-4 space-y-3">
        <p className="text-sm text-gray-700">{comment.content}</p>
        
        {/* Replies */}
        {comment.replies && comment.replies.length > 0 && (
          <div className="space-y-2 pl-3 border-l-2 border-gray-200">
            {comment.replies.map((reply) => (
              <div key={reply.id} className="text-sm">
                <div className="flex items-center space-x-2 mb-1">
                  {reply.author.image ? (
                    <img 
                      src={reply.author.image} 
                      alt={reply.author.name}
                      className="h-5 w-5 rounded-full"
                    />
                  ) : (
                    <div className="h-5 w-5 rounded-full bg-gray-200" />
                  )}
                  <span className="font-medium text-xs">{reply.author.name}</span>
                  <span className="text-xs text-gray-400">
                    {new Date(reply.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-gray-600 pl-7">{reply.content}</p>
              </div>
            ))}
          </div>
        )}
        
        {/* Reply Input */}
        {isReplying ? (
          <div className="space-y-2">
            <Input
              value={replyContent}
              onChange={(e) => setReplyContent(e.target.value)}
              placeholder="Write a reply..."
              className="text-sm"
              autoFocus
            />
            <div className="flex justify-end space-x-2">
              <Button 
                size="sm" 
                variant="ghost"
                onClick={() => {
                  setIsReplying(false)
                  setReplyContent('')
                }}
              >
                Cancel
              </Button>
              <Button 
                size="sm"
                onClick={handleReply}
                disabled={!replyContent.trim()}
              >
                Reply
              </Button>
            </div>
          </div>
        ) : (
          <Button 
            variant="ghost" 
            size="sm" 
            className="text-gray-500"
            onClick={() => setIsReplying(true)}
          >
            <Reply className="h-3 w-3 mr-1" />
            Reply
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

interface InlineCommentMarkerProps {
  comment: {
    id: string
    content: string
    author: { name: string; image?: string }
    createdAt: Date
    resolved?: boolean
  }
  position: { top: number }
  isActive?: boolean
  onClick?: () => void
}

export function InlineCommentMarker({
  comment,
  position,
  isActive,
  onClick
}: InlineCommentMarkerProps) {
  return (
    <button
      onClick={onClick}
      className={`
        absolute -right-8 w-6 h-6 rounded-full flex items-center justify-center
        transition-all hover:scale-110
        ${comment.resolved 
          ? 'bg-green-100 text-green-600' 
          : isActive 
            ? 'bg-blue-600 text-white' 
            : 'bg-yellow-400 text-yellow-900'
        }
      `}
      style={{ top: position.top }}
    >
      <MessageSquare className="h-3 w-3" />
    </button>
  )
}

interface NewCommentPopoverProps {
  position: { top: number; left: number }
  onSubmit: (content: string) => void
  onCancel: () => void
}

export function NewCommentPopover({
  position,
  onSubmit,
  onCancel
}: NewCommentPopoverProps) {
  const [content, setContent] = useState('')

  return (
    <Card 
      className="absolute w-72 shadow-lg z-50"
      style={{ top: position.top, left: position.left }}
    >
      <CardContent className="p-3 space-y-3">
        <Input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Add a comment..."
          className="text-sm"
          autoFocus
        />
        <div className="flex justify-end space-x-2">
          <Button 
            size="sm" 
            variant="ghost"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button 
            size="sm"
            onClick={() => {
              if (content.trim()) {
                onSubmit(content)
              }
            }}
            disabled={!content.trim()}
          >
            Comment
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
