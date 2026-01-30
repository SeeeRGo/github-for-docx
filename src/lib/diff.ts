/**
 * Diff computation utilities for comparing document versions
 * Implements a simple line-based diff algorithm
 */

export interface DiffLine {
  type: 'unchanged' | 'added' | 'removed'
  content: string
  lineNumber: { old?: number; new?: number }
}

/**
 * Compute the diff between two text contents
 * Uses a simple LCS (Longest Common Subsequence) approach
 */
export function computeDiff(oldContent: string, newContent: string): DiffLine[] {
  const oldLines = oldContent.split('\n')
  const newLines = newContent.split('\n')
  
  // Build LCS matrix
  const matrix: number[][] = Array(oldLines.length + 1)
    .fill(null)
    .map(() => Array(newLines.length + 1).fill(0))
  
  for (let i = 1; i <= oldLines.length; i++) {
    for (let j = 1; j <= newLines.length; j++) {
      if (oldLines[i - 1] === newLines[j - 1]) {
        matrix[i][j] = matrix[i - 1][j - 1] + 1
      } else {
        matrix[i][j] = Math.max(matrix[i - 1][j], matrix[i][j - 1])
      }
    }
  }
  
  // Backtrack to find diff
  const diff: DiffLine[] = []
  let i = oldLines.length
  let j = newLines.length
  let oldLineNum = oldLines.length
  let newLineNum = newLines.length
  
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldLines[i - 1] === newLines[j - 1]) {
      // Line unchanged
      diff.unshift({
        type: 'unchanged',
        content: oldLines[i - 1],
        lineNumber: { old: oldLineNum, new: newLineNum }
      })
      i--
      j--
      oldLineNum--
      newLineNum--
    } else if (j > 0 && (i === 0 || matrix[i][j - 1] >= matrix[i - 1][j])) {
      // Line added
      diff.unshift({
        type: 'added',
        content: newLines[j - 1],
        lineNumber: { new: newLineNum }
      })
      j--
      newLineNum--
    } else {
      // Line removed
      diff.unshift({
        type: 'removed',
        content: oldLines[i - 1],
        lineNumber: { old: oldLineNum }
      })
      i--
      oldLineNum--
    }
  }
  
  return diff
}

/**
 * Extract text content from a DOCX file buffer
 * This is a simplified version - in production, you'd use mammoth.js or similar
 */
export async function extractTextFromDocx(buffer: Buffer): Promise<string> {
  // For now, return placeholder text
  // In production, use mammoth.js:
  // const result = await mammoth.extractRawText({ buffer })
  // return result.value
  
  return 'Document content extracted from DOCX'
}

/**
 * Get diff statistics
 */
export function getDiffStats(diff: DiffLine[]) {
  return {
    additions: diff.filter(d => d.type === 'added').length,
    deletions: diff.filter(d => d.type === 'removed').length,
    unchanged: diff.filter(d => d.type === 'unchanged').length,
    total: diff.length
  }
}

/**
 * Format diff for display
 */
export function formatDiff(diff: DiffLine[]): string {
  return diff.map(line => {
    const prefix = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '
    return `${prefix} ${line.content}`
  }).join('\n')
}
