'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ChevronLeft, ChevronRight, GitCommit, ArrowRight } from 'lucide-react'

interface DiffLine {
  type: 'unchanged' | 'added' | 'removed'
  content: string
  lineNumber: { old?: number; new?: number }
}

interface DiffViewerProps {
  version1: {
    id: string
    version: number
    commitMessage: string
    author: { name: string; image?: string }
    createdAt: Date
  }
  version2: {
    id: string
    version: number
    commitMessage: string
    author: { name: string; image?: string }
    createdAt: Date
  }
  diff: DiffLine[]
  viewMode?: 'side-by-side' | 'unified'
}

export function DiffViewer({
  version1,
  version2,
  diff,
  viewMode = 'unified'
}: DiffViewerProps) {
  const [mode, setMode] = useState<'unified' | 'side-by-side'>(viewMode)

  const stats = {
    additions: diff.filter(d => d.type === 'added').length,
    deletions: diff.filter(d => d.type === 'removed').length,
    unchanged: diff.filter(d => d.type === 'unchanged').length
  }

  return (
    <Card className="h-full">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            {/* Version 1 */}
            <div className="flex items-center space-x-2 text-sm">
              <GitCommit className="h-4 w-4 text-gray-400" />
              <div>
                <p className="font-medium">v{version1.version}</p>
                <p className="text-gray-500">{new Date(version1.createdAt).toLocaleDateString()}</p>
              </div>
            </div>
            
            <ArrowRight className="h-4 w-4 text-gray-400" />
            
            {/* Version 2 */}
            <div className="flex items-center space-x-2 text-sm">
              <GitCommit className="h-4 w-4 text-blue-500" />
              <div>
                <p className="font-medium">v{version2.version}</p>
                <p className="text-gray-500">{new Date(version2.createdAt).toLocaleDateString()}</p>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            {/* Stats */}
            <div className="flex items-center space-x-3 text-sm">
              <span className="text-green-600">+{stats.additions}</span>
              <span className="text-red-600">-{stats.deletions}</span>
              <span className="text-gray-500">{stats.unchanged} unchanged</span>
            </div>

            {/* View Mode Toggle */}
            <div className="flex rounded-lg border overflow-hidden">
              <button
                onClick={() => setMode('unified')}
                className={`px-3 py-1 text-sm ${mode === 'unified' ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}
              >
                Unified
              </button>
              <button
                onClick={() => setMode('side-by-side')}
                className={`px-3 py-1 text-sm ${mode === 'side-by-side' ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}
              >
                Split
              </button>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {mode === 'unified' ? (
          <UnifiedDiffView diff={diff} />
        ) : (
          <SideBySideDiffView diff={diff} />
        )}
      </CardContent>
    </Card>
  )
}

function UnifiedDiffView({ diff }: { diff: DiffLine[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <tbody>
          {diff.map((line, index) => (
            <tr 
              key={index}
              className={
                line.type === 'added' ? 'bg-green-50' :
                line.type === 'removed' ? 'bg-red-50' : ''
              }
            >
              <td className="w-16 px-2 text-right text-gray-400 font-mono text-xs select-none">
                {line.lineNumber.new || line.lineNumber.old || ''}
              </td>
              <td className="w-8 px-2 select-none">
                <span className={
                  line.type === 'added' ? 'text-green-600' :
                  line.type === 'removed' ? 'text-red-600' : 'text-gray-400'
                }>
                  {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                </span>
              </td>
              <td className="px-4 py-1 font-mono whitespace-pre-wrap">
                {line.content}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SideBySideDiffView({ diff }: { diff: DiffLine[] }) {
  return (
    <div className="grid grid-cols-2 divide-x">
      {/* Left Side - Original */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <tbody>
            {diff.filter(l => l.type !== 'added').map((line, index) => (
              <tr 
                key={`old-${index}`}
                className={
                  line.type === 'removed' ? 'bg-red-50' : ''
                }
              >
                <td className="w-12 px-2 text-right text-gray-400 font-mono text-xs select-none">
                  {line.lineNumber.old || ''}
                </td>
                <td className="w-8 px-2 select-none">
                  <span className={line.type === 'removed' ? 'text-red-600' : 'text-gray-400'}>
                    {line.type === 'removed' ? '-' : ' '}
                  </span>
                </td>
                <td className="px-4 py-1 font-mono whitespace-pre-wrap">
                  {line.content}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Right Side - Modified */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <tbody>
            {diff.filter(l => l.type !== 'removed').map((line, index) => (
              <tr 
                key={`new-${index}`}
                className={
                  line.type === 'added' ? 'bg-green-50' : ''
                }
              >
                <td className="w-12 px-2 text-right text-gray-400 font-mono text-xs select-none">
                  {line.lineNumber.new || ''}
                </td>
                <td className="w-8 px-2 select-none">
                  <span className={line.type === 'added' ? 'text-green-600' : 'text-gray-400'}>
                    {line.type === 'added' ? '+' : ' '}
                  </span>
                </td>
                <td className="px-4 py-1 font-mono whitespace-pre-wrap">
                  {line.content}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
