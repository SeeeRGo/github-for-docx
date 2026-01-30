import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"
import type { ParsedParagraph, ParsedTable, DocumentElement, CommentPosition } from "@/types"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatRelativeTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - d.getTime()) / 1000);

  if (diffInSeconds < 60) {
    return 'just now';
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  } else if (diffInSeconds < 604800) {
    const days = Math.floor(diffInSeconds / 86400);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  } else {
    return formatDate(d);
  }
}

export function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

export function mergeDocumentElements(
  paragraphs: ParsedParagraph[],
  tables: ParsedTable[]
): DocumentElement[] {
  const elements: DocumentElement[] = [];
  let pIndex = 0;
  let tIndex = 0;

  while (pIndex < paragraphs.length || tIndex < tables.length) {
    const paragraph = paragraphs[pIndex];
    const table = tables[tIndex];

    if (paragraph && (!table || paragraph.index < table.index)) {
      elements.push({ type: 'paragraph', data: paragraph });
      pIndex++;
    } else if (table) {
      elements.push({ type: 'table', data: table });
      tIndex++;
    }
  }

  return elements;
}

export function parseJsonPosition(position: string | null): CommentPosition | null {
  if (!position) return null;
  try {
    return JSON.parse(position) as CommentPosition;
  } catch {
    return null;
  }
}

export function stringifyJsonPosition(position: CommentPosition | null): string | null {
  if (!position) return null;
  try {
    return JSON.stringify(position);
  } catch {
    return null;
  }
}
