'use client'

import { useState } from 'react'
import { useMutation } from "convex/react";
// @ts-ignore - Generated types will be available after running convex dev
import { api } from "../../../../convex/_generated/api";
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import { DocumentUploadModal } from '@/components/documents/document-upload-modal'

interface RepositoryClientProps {
  repositoryId: string
}

export function RepositoryClient({ repositoryId }: RepositoryClientProps) {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)
  const createDocument = useMutation(api.documents.create);

  const handleUploadSuccess = async (data: { title: string; description?: string; fileContent: string }) => {
    try {
      await createDocument({
        repositoryId,
        title: data.title,
        description: data.description,
        fileContent: data.fileContent,
      });
      setIsUploadModalOpen(false);
      // Refresh the page to show the new document
      window.location.reload();
    } catch (error) {
      console.error("Failed to create document:", error);
      alert("Failed to create document");
    }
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
