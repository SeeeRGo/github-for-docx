'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import { DocumentUploadModal } from '@/components/documents/document-upload-modal'

interface RepositoryClientProps {
  repositoryId: string
}

export function RepositoryClient({ repositoryId }: RepositoryClientProps) {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)

  const handleUploadSuccess = (data: { title: string; description?: string; fileContent: string }) => {
    // For now, just refresh the page to show the new document
    // In a real app, we'd use tRPC mutations properly
    window.location.reload()
  }

  return (
    <>
      <Button onClick={() => setIsUploadModalOpen(true)}>
        <Plus className="h-4 w-4 mr-2" />
        New Document
      </Button>

      <DocumentUploadModal
        repositoryId={repositoryId}
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onSuccess={handleUploadSuccess}
      />
    </>
  )
}
