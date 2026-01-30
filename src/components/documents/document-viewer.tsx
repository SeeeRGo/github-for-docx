'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Download } from 'lucide-react'

interface DocumentViewerProps {
  documentId: string
  content: string // HTML or plain text content
  onAddComment?: (position: { paragraph: number; offset: number }) => void
  comments?: Array<{
    id: string
    position: { paragraph: number; offset: number; length: number }
    content: string
    author: { name: string; image?: string }
  }>
}

export function DocumentViewer({ 
  documentId, 
  content, 
  onAddComment,
  comments = [] 
}: DocumentViewerProps) {
  const [zoom, setZoom] = useState(100)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedText, setSelectedText] = useState<{ paragraph: number; offset: number; length: number } | null>(null)

  const handleTextSelection = () => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) return

    // Get position info - this would be more sophisticated in production
    const range = selection.getRangeAt(0)
    const paragraph = parseInt(range.startContainer.parentElement?.dataset?.paragraph || '0')
    const offset = range.startOffset
    const length = selection.toString().length

    setSelectedText({ paragraph, offset, length })
  }

  return (
    <Card className="h-full">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <CardTitle>Document Viewer</CardTitle>
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="icon" onClick={() => setZoom(z => Math.max(50, z - 10))}>
              <ZoomOut className="h-4 w-4" />
            </Button>
            <span className="text-sm text-gray-500">{zoom}%</span>
            <Button variant="outline" size="icon" onClick={() => setZoom(z => Math.min(200, z + 10))}>
              <ZoomIn className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon">
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {/* Document Content */}
        <div 
          className="p-8 min-h-[600px] prose max-w-none"
          style={{ zoom: zoom / 100 }}
          onMouseUp={handleTextSelection}
          dangerouslySetInnerHTML={{ __html: content }}
        />

        {/* Comment Markers */}
        {comments.map((comment) => (
          <div
            key={comment.id}
            className="absolute bg-yellow-100 border border-yellow-300 rounded p-2 text-xs"
            style={{
              // Calculate position based on paragraph
              top: `${comment.position.paragraph * 40 + 100}px`,
              left: `${comment.position.offset * 8 + 50}px`
            }}
          >
            {comment.content}
          </div>
        ))}

        {/* Selection Popup */}
        {selectedText && onAddComment && (
          <div className="fixed bottom-4 right-4 bg-white shadow-lg rounded-lg p-4 border">
            <p className="text-sm mb-2">Add comment at selection?</p>
            <div className="flex space-x-2">
              <Button size="sm" onClick={() => onAddComment(selectedText)}>
                Add Comment
              </Button>
              <Button size="sm" variant="outline" onClick={() => setSelectedText(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
