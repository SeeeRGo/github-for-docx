# Document Parsing and Diff Visualization - Technical Specification

## Overview

This document provides detailed technical specifications for parsing DOCX documents, generating diffs between versions, and visualizing changes in a user-friendly manner. This is a critical component of the GitHub-like DOCX collaboration platform.

---

## 1. DOCX Document Structure

### Understanding DOCX Format

DOCX files are ZIP archives containing XML files following the Office Open XML (OOXML) standard:

```
document.docx
├── [Content_Types].xml
├── _rels/
│   └── .rels
├── word/
│   ├── document.xml          # Main document content
│   ├── styles.xml            # Document styles
│   ├── settings.xml          # Document settings
│   ├── numbering.xml         # Numbering definitions
│   ├── fonts.xml             # Font definitions
│   ├── webSettings.xml       # Web settings
│   └── header*.xml           # Headers
└── docProps/
    ├── core.xml              # Core properties
    └── app.xml               # Application properties
```

### Key XML Elements

The main content is in `word/document.xml` with these important elements:

```xml
<w:document>
  <w:body>
    <w:p>                    <!-- Paragraph -->
      <w:pPr>                <!-- Paragraph properties -->
        <w:pStyle w:val="Heading1"/>
      </w:pPr>
      <w:r>                  <!-- Run (text with formatting) -->
        <w:rPr>              <!-- Run properties -->
          <w:b/>             <!-- Bold -->
          <w:i/>             <!-- Italic -->
        </w:rPr>
        <w:t>Text content</w:t>
      </w:r>
    </w:p>
    <w:tbl>                  <!-- Table -->
      <w:tr>                 <!-- Table row -->
        <w:tc>               <!-- Table cell -->
          <w:p>...</w:p>
        </w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>
```

---

## 2. Document Parsing Strategy

### 2.1 Backend Parsing (Node.js)

**Library Choice**: `docx` (npm package)

```typescript
// src/server/services/document-parser.ts
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell } from 'docx';
import * as JSZip from 'jszip';

export interface ParsedDocument {
  id: string;
  title: string;
  paragraphs: ParsedParagraph[];
  tables: ParsedTable[];
  metadata: DocumentMetadata;
  rawXml: string;
}

export interface ParsedParagraph {
  id: string;
  index: number;
  style: string | null;
  alignment: string | null;
  runs: ParsedRun[];
  numbering: {
    level: number;
    id: string;
  } | null;
}

export interface ParsedRun {
  id: string;
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string | null;
  fontSize: number | null;
  fontFamily: string | null;
}

export interface ParsedTable {
  id: string;
  index: number;
  rows: ParsedTableRow[];
  style: string | null;
}

export interface ParsedTableRow {
  id: string;
  index: number;
  cells: ParsedTableCell[];
}

export interface ParsedTableCell {
  id: string;
  index: number;
  paragraphs: ParsedParagraph[];
  colspan: number;
  rowspan: number;
}

export interface DocumentMetadata {
  title: string;
  author: string;
  created: Date;
  modified: Date;
  pageCount: number;
  wordCount: number;
}

export class DocumentParser {
  /**
   * Parse a DOCX file buffer into a structured format
   */
  async parseDocument(buffer: Buffer): Promise<ParsedDocument> {
    const zip = await JSZip.loadAsync(buffer);
    
    // Extract main document XML
    const documentXml = await zip.file('word/document.xml')?.async('string');
    if (!documentXml) {
      throw new Error('Invalid DOCX file: missing document.xml');
    }

    // Parse XML content
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(documentXml, 'text/xml');

    // Extract metadata
    const metadata = await this.extractMetadata(zip);

    // Parse paragraphs
    const paragraphs = this.parseParagraphs(xmlDoc);

    // Parse tables
    const tables = this.parseTables(xmlDoc);

    return {
      id: this.generateId(),
      title: metadata.title || 'Untitled Document',
      paragraphs,
      tables,
      metadata,
      rawXml: documentXml,
    };
  }

  /**
   * Extract document metadata from docProps
   */
  private async extractMetadata(zip: JSZip): Promise<DocumentMetadata> {
    const coreXml = await zip.file('docProps/core.xml')?.async('string');
    const appXml = await zip.file('docProps/app.xml')?.async('string');

    const parser = new DOMParser();
    const coreDoc = coreXml ? parser.parseFromString(coreXml, 'text/xml') : null;
    const appDoc = appXml ? parser.parseFromString(appXml, 'text/xml') : null;

    const getTagValue = (doc: Document | null, tagName: string) => {
      if (!doc) return null;
      const element = doc.getElementsByTagName(tagName)[0];
      return element?.textContent || null;
    };

    return {
      title: getTagValue(coreDoc, 'dc:title') || '',
      author: getTagValue(coreDoc, 'dc:creator') || '',
      created: getTagValue(coreDoc, 'dcterms:created') 
        ? new Date(getTagValue(coreDoc, 'dcterms:created')!) 
        : new Date(),
      modified: getTagValue(coreDoc, 'dcterms:modified')
        ? new Date(getTagValue(coreDoc, 'dcterms:modified')!)
        : new Date(),
      pageCount: parseInt(getTagValue(appDoc, 'Pages') || '0'),
      wordCount: parseInt(getTagValue(appDoc, 'Words') || '0'),
    };
  }

  /**
   * Parse all paragraphs from the document
   */
  private parseParagraphs(xmlDoc: Document): ParsedParagraph[] {
    const paragraphs: ParsedParagraph[] = [];
    const paragraphElements = xmlDoc.getElementsByTagName('w:p');

    for (let i = 0; i < paragraphElements.length; i++) {
      const pElement = paragraphElements[i];
      const paragraph = this.parseParagraph(pElement, i);
      paragraphs.push(paragraph);
    }

    return paragraphs;
  }

  /**
   * Parse a single paragraph element
   */
  private parseParagraph(pElement: Element, index: number): ParsedParagraph {
    // Extract paragraph properties
    const pPr = pElement.getElementsByTagName('w:pPr')[0];
    const style = this.getStyleValue(pPr, 'w:pStyle');
    const alignment = this.getAlignment(pPr);
    const numbering = this.getNumbering(pPr);

    // Parse runs (text segments with formatting)
    const runElements = pElement.getElementsByTagName('w:r');
    const runs: ParsedRun[] = [];

    for (let i = 0; i < runElements.length; i++) {
      const run = this.parseRun(runElements[i], i);
      if (run.text) {
        runs.push(run);
      }
    }

    return {
      id: this.generateId(),
      index,
      style,
      alignment,
      runs,
      numbering,
    };
  }

  /**
   * Parse a single run element
   */
  private parseRun(rElement: Element, index: number): ParsedRun {
    const rPr = rElement.getElementsByTagName('w:rPr')[0];
    const tElement = rElement.getElementsByTagName('w:t')[0];
    const text = tElement?.textContent || '';

    return {
      id: this.generateId(),
      text,
      bold: this.hasProperty(rPr, 'w:b'),
      italic: this.hasProperty(rPr, 'w:i'),
      underline: this.hasProperty(rPr, 'w:u'),
      color: this.getColorValue(rPr),
      fontSize: this.getFontSize(rPr),
      fontFamily: this.getFontFamily(rPr),
    };
  }

  /**
   * Parse all tables from the document
   */
  private parseTables(xmlDoc: Document): ParsedTable[] {
    const tables: ParsedTable[] = [];
    const tableElements = xmlDoc.getElementsByTagName('w:tbl');

    for (let i = 0; i < tableElements.length; i++) {
      const table = this.parseTable(tableElements[i], i);
      tables.push(table);
    }

    return tables;
  }

  /**
   * Parse a single table element
   */
  private parseTable(tblElement: Element, index: number): ParsedTable {
    const tblPr = tblElement.getElementsByTagName('w:tblPr')[0];
    const style = this.getStyleValue(tblPr, 'w:tblStyle');

    const rowElements = tblElement.getElementsByTagName('w:tr');
    const rows: ParsedTableRow[] = [];

    for (let i = 0; i < rowElements.length; i++) {
      const row = this.parseTableRow(rowElements[i], i);
      rows.push(row);
    }

    return {
      id: this.generateId(),
      index,
      rows,
      style,
    };
  }

  /**
   * Parse a single table row
   */
  private parseTableRow(trElement: Element, index: number): ParsedTableRow {
    const cellElements = trElement.getElementsByTagName('w:tc');
    const cells: ParsedTableCell[] = [];

    for (let i = 0; i < cellElements.length; i++) {
      const cell = this.parseTableCell(cellElements[i], i);
      cells.push(cell);
    }

    return {
      id: this.generateId(),
      index,
      cells,
    };
  }

  /**
   * Parse a single table cell
   */
  private parseTableCell(tcElement: Element, index: number): ParsedTableCell {
    const tcPr = tcElement.getElementsByTagName('w:tcPr')[0];
    const colspan = this.getGridSpan(tcPr);
    const rowspan = this.getVMerge(tcPr);

    // Parse paragraphs within the cell
    const paragraphElements = tcElement.getElementsByTagName('w:p');
    const paragraphs: ParsedParagraph[] = [];

    for (let i = 0; i < paragraphElements.length; i++) {
      const paragraph = this.parseParagraph(paragraphElements[i], i);
      paragraphs.push(paragraph);
    }

    return {
      id: this.generateId(),
      index,
      paragraphs,
      colspan,
      rowspan,
    };
  }

  // Helper methods
  private getStyleValue(element: Element | undefined, tagName: string): string | null {
    if (!element) return null;
    const styleElement = element.getElementsByTagName(tagName)[0];
    return styleElement?.getAttribute('w:val') || null;
  }

  private getAlignment(pPr: Element | undefined): string | null {
    if (!pPr) return null;
    const jc = pPr.getElementsByTagName('w:jc')[0];
    return jc?.getAttribute('w:val') || null;
  }

  private getNumbering(pPr: Element | undefined): { level: number; id: string } | null {
    if (!pPr) return null;
    const numPr = pPr.getElementsByTagName('w:numPr')[0];
    if (!numPr) return null;

    const ilvl = numPr.getElementsByTagName('w:ilvl')[0];
    const numId = numPr.getElementsByTagName('w:numId')[0];

    if (!ilvl || !numId) return null;

    return {
      level: parseInt(ilvl.getAttribute('w:val') || '0'),
      id: numId.getAttribute('w:val') || '',
    };
  }

  private hasProperty(rPr: Element | undefined, tagName: string): boolean {
    if (!rPr) return false;
    return rPr.getElementsByTagName(tagName).length > 0;
  }

  private getColorValue(rPr: Element | undefined): string | null {
    if (!rPr) return null;
    const color = rPr.getElementsByTagName('w:color')[0];
    return color?.getAttribute('w:val') || null;
  }

  private getFontSize(rPr: Element | undefined): number | null {
    if (!rPr) return null;
    const sz = rPr.getElementsByTagName('w:sz')[0];
    const value = sz?.getAttribute('w:val');
    return value ? parseInt(value) / 2 : null; // Word uses half-points
  }

  private getFontFamily(rPr: Element | undefined): string | null {
    if (!rPr) return null;
    const fonts = rPr.getElementsByTagName('w:rFonts')[0];
    return fonts?.getAttribute('w:ascii') || null;
  }

  private getGridSpan(tcPr: Element | undefined): number {
    if (!tcPr) return 1;
    const gridSpan = tcPr.getElementsByTagName('w:gridSpan')[0];
    return parseInt(gridSpan?.getAttribute('w:val') || '1');
  }

  private getVMerge(tcPr: Element | undefined): number {
    if (!tcPr) return 1;
    const vMerge = tcPr.getElementsByTagName('w:vMerge')[0];
    const val = vMerge?.getAttribute('w:val');
    return val === 'restart' ? 1 : 0;
  }

  private generateId(): string {
    return Math.random().toString(36).substring(2, 15);
  }
}
```

### 2.2 Frontend Document Rendering

**Library Choice**: `mammoth.js` for rendering, custom React components for diff visualization

```typescript
// src/components/documents/DocumentViewer.tsx
import React from 'react';
import { ParsedDocument } from '@/types';

interface DocumentViewerProps {
  document: ParsedDocument;
  mode: 'view' | 'edit' | 'diff';
  changes?: DocumentChange[];
  onCommentClick?: (position: CommentPosition) => void;
}

export const DocumentViewer: React.FC<DocumentViewerProps> = ({
  document,
  mode,
  changes,
  onCommentClick,
}) => {
  return (
    <div className="document-viewer">
      <DocumentHeader document={document} />
      <DocumentBody 
        paragraphs={document.paragraphs}
        tables={document.tables}
        mode={mode}
        changes={changes}
        onCommentClick={onCommentClick}
      />
    </div>
  );
};

const DocumentHeader: React.FC<{ document: ParsedDocument }> = ({ document }) => (
  <div className="document-header">
    <h1>{document.title}</h1>
    <div className="document-meta">
      <span>Author: {document.metadata.author}</span>
      <span>Modified: {document.metadata.modified.toLocaleDateString()}</span>
      <span>Words: {document.metadata.wordCount}</span>
    </div>
  </div>
);

interface DocumentBodyProps {
  paragraphs: ParsedParagraph[];
  tables: ParsedTable[];
  mode: 'view' | 'edit' | 'diff';
  changes?: DocumentChange[];
  onCommentClick?: (position: CommentPosition) => void;
}

const DocumentBody: React.FC<DocumentBodyProps> = ({
  paragraphs,
  tables,
  mode,
  changes,
  onCommentClick,
}) => {
  // Merge paragraphs and tables in document order
  const elements = mergeDocumentElements(paragraphs, tables);

  return (
    <div className="document-body">
      {elements.map((element, index) => {
        if (element.type === 'paragraph') {
          return (
            <DocumentParagraph
              key={element.data.id}
              paragraph={element.data}
              mode={mode}
              changes={changes?.filter(c => c.type === 'paragraph' && c.index === element.data.index)}
              onCommentClick={onCommentClick}
            />
          );
        } else {
          return (
            <DocumentTable
              key={element.data.id}
              table={element.data}
              mode={mode}
              changes={changes?.filter(c => c.type === 'table' && c.index === element.data.index)}
              onCommentClick={onCommentClick}
            />
          );
        }
      })}
    </div>
  );
};
```

---

## 3. Diff Generation System

### 3.1 Diff Algorithm Strategy

We'll use a multi-level diff approach:

1. **Paragraph-level diff**: Detect added, deleted, or modified paragraphs
2. **Run-level diff**: Within modified paragraphs, detect text changes
3. **Formatting diff**: Track formatting changes separately

**Library Choice**: `diff-match-patch` for text diffing

```typescript
// src/server/services/diff-generator.ts
import { diff_match_patch } from 'diff-match-patch';

export interface DocumentChange {
  type: 'paragraph' | 'table' | 'run';
  index: number;
  changeType: 'added' | 'deleted' | 'modified' | 'moved';
  oldContent?: any;
  newContent?: any;
  changes?: RunChange[];
  position?: {
    paragraph: number;
    offset: number;
    length: number;
  };
}

export interface RunChange {
  type: 'added' | 'deleted' | 'modified';
  oldText?: string;
  newText?: string;
  oldFormatting?: RunFormatting;
  newFormatting?: RunFormatting;
  offset: number;
  length: number;
}

export interface RunFormatting {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string | null;
  fontSize: number | null;
  fontFamily: string | null;
}

export class DiffGenerator {
  private dmp: diff_match_patch;

  constructor() {
    this.dmp = new diff_match_patch();
    this.dmp.Diff_Timeout = 1.0;
    this.dmp.Diff_EditCost = 4;
  }

  /**
   * Generate diff between two document versions
   */
  generateDiff(
    oldDocument: ParsedDocument,
    newDocument: ParsedDocument
  ): DocumentChange[] {
    const changes: DocumentChange[] = [];

    // Diff paragraphs
    const paragraphChanges = this.diffParagraphs(
      oldDocument.paragraphs,
      newDocument.paragraphs
    );
    changes.push(...paragraphChanges);

    // Diff tables
    const tableChanges = this.diffTables(
      oldDocument.tables,
      newDocument.tables
    );
    changes.push(...tableChanges);

    return changes;
  }

  /**
   * Diff paragraphs between two versions
   */
  private diffParagraphs(
    oldParagraphs: ParsedParagraph[],
    newParagraphs: ParsedParagraph[]
  ): DocumentChange[] {
    const changes: DocumentChange[] = [];

    // Use LCS (Longest Common Subsequence) to find matching paragraphs
    const lcs = this.computeLCS(oldParagraphs, newParagraphs);

    let oldIndex = 0;
    let newIndex = 0;

    for (const match of lcs) {
      // Process deleted paragraphs
      while (oldIndex < match.oldIndex) {
        changes.push({
          type: 'paragraph',
          index: oldIndex,
          changeType: 'deleted',
          oldContent: oldParagraphs[oldIndex],
        });
        oldIndex++;
      }

      // Process added paragraphs
      while (newIndex < match.newIndex) {
        changes.push({
          type: 'paragraph',
          index: newIndex,
          changeType: 'added',
          newContent: newParagraphs[newIndex],
        });
        newIndex++;
      }

      // Check if matching paragraph has changes
      const oldPara = oldParagraphs[match.oldIndex];
      const newPara = newParagraphs[match.newIndex];
      const runChanges = this.diffRuns(oldPara.runs, newPara.runs);

      if (runChanges.length > 0 || this.hasStyleChange(oldPara, newPara)) {
        changes.push({
          type: 'paragraph',
          index: newIndex,
          changeType: 'modified',
          oldContent: oldPara,
          newContent: newPara,
          changes: runChanges,
        });
      }

      oldIndex++;
      newIndex++;
    }

    // Process remaining paragraphs
    while (oldIndex < oldParagraphs.length) {
      changes.push({
        type: 'paragraph',
        index: oldIndex,
        changeType: 'deleted',
        oldContent: oldParagraphs[oldIndex],
      });
      oldIndex++;
    }

    while (newIndex < newParagraphs.length) {
      changes.push({
        type: 'paragraph',
        index: newIndex,
        changeType: 'added',
        newContent: newParagraphs[newIndex],
      });
      newIndex++;
    }

    return changes;
  }

  /**
   * Diff runs within a paragraph
   */
  private diffRuns(
    oldRuns: ParsedRun[],
    newRuns: ParsedRun[]
  ): RunChange[] {
    const changes: RunChange[] = [];

    // Combine runs into text for diffing
    const oldText = oldRuns.map(r => r.text).join('');
    const newText = newRuns.map(r => r.text).join('');

    // Generate diff
    const diffs = this.dmp.diff_main(oldText, newText);
    this.dmp.diff_cleanupSemantic(diffs);

    // Map diffs back to runs
    let oldOffset = 0;
    let newOffset = 0;

    for (const diff of diffs) {
      const [type, text] = diff;
      const length = text.length;

      if (type === 0) {
        // No change
        oldOffset += length;
        newOffset += length;
      } else if (type === -1) {
        // Deletion
        changes.push({
          type: 'deleted',
          oldText: text,
          offset: oldOffset,
          length,
        });
        oldOffset += length;
      } else if (type === 1) {
        // Addition
        changes.push({
          type: 'added',
          newText: text,
          offset: newOffset,
          length,
        });
        newOffset += length;
      }
    }

    // Check for formatting changes in unchanged text
    const formattingChanges = this.diffFormatting(oldRuns, newRuns);
    changes.push(...formattingChanges);

    return changes;
  }

  /**
   * Detect formatting changes between runs
   */
  private diffFormatting(
    oldRuns: ParsedRun[],
    newRuns: ParsedRun[]
  ): RunChange[] {
    const changes: RunChange[] = [];
    const maxLength = Math.max(oldRuns.length, newRuns.length);

    for (let i = 0; i < maxLength; i++) {
      const oldRun = oldRuns[i];
      const newRun = newRuns[i];

      if (!oldRun || !newRun) continue;

      if (oldRun.text !== newRun.text) continue;

      const oldFormatting: RunFormatting = {
        bold: oldRun.bold,
        italic: oldRun.italic,
        underline: oldRun.underline,
        color: oldRun.color,
        fontSize: oldRun.fontSize,
        fontFamily: oldRun.fontFamily,
      };

      const newFormatting: RunFormatting = {
        bold: newRun.bold,
        italic: newRun.italic,
        underline: newRun.underline,
        color: newRun.color,
        fontSize: newRun.fontSize,
        fontFamily: newRun.fontFamily,
      };

      if (!this.formattingEqual(oldFormatting, newFormatting)) {
        changes.push({
          type: 'modified',
          oldText: oldRun.text,
          newText: newRun.text,
          oldFormatting,
          newFormatting,
          offset: 0,
          length: oldRun.text.length,
        });
      }
    }

    return changes;
  }

  /**
   * Diff tables between two versions
   */
  private diffTables(
    oldTables: ParsedTable[],
    newTables: ParsedTable[]
  ): DocumentChange[] {
    const changes: DocumentChange[] = [];

    // Similar approach to paragraph diffing
    const lcs = this.computeLCS(oldTables, newTables);

    let oldIndex = 0;
    let newIndex = 0;

    for (const match of lcs) {
      // Process deleted tables
      while (oldIndex < match.oldIndex) {
        changes.push({
          type: 'table',
          index: oldIndex,
          changeType: 'deleted',
          oldContent: oldTables[oldIndex],
        });
        oldIndex++;
      }

      // Process added tables
      while (newIndex < match.newIndex) {
        changes.push({
          type: 'table',
          index: newIndex,
          changeType: 'added',
          newContent: newTables[newIndex],
        });
        newIndex++;
      }

      // Check for table modifications
      const oldTable = oldTables[match.oldIndex];
      const newTable = newTables[match.newIndex];

      if (this.hasTableChanges(oldTable, newTable)) {
        changes.push({
          type: 'table',
          index: newIndex,
          changeType: 'modified',
          oldContent: oldTable,
          newContent: newTable,
        });
      }

      oldIndex++;
      newIndex++;
    }

    // Process remaining tables
    while (oldIndex < oldTables.length) {
      changes.push({
        type: 'table',
        index: oldIndex,
        changeType: 'deleted',
        oldContent: oldTables[oldIndex],
      });
      oldIndex++;
    }

    while (newIndex < newTables.length) {
      changes.push({
        type: 'table',
        index: newIndex,
        changeType: 'added',
        newContent: newTables[newIndex],
      });
      newIndex++;
    }

    return changes;
  }

  /**
   * Compute Longest Common Subsequence for matching elements
   */
  private computeLCS<T>(
    oldArray: T[],
    newArray: T[]
  ): Array<{ oldIndex: number; newIndex: number }> {
    // Use dynamic programming to find LCS
    const m = oldArray.length;
    const n = newArray.length;
    const dp: number[][] = Array(m + 1)
      .fill(null)
      .map(() => Array(n + 1).fill(0));

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (this.elementsEqual(oldArray[i - 1], newArray[j - 1])) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
      }
    }

    // Backtrack to find matches
    const matches: Array<{ oldIndex: number; newIndex: number }> = [];
    let i = m;
    let j = n;

    while (i > 0 && j > 0) {
      if (this.elementsEqual(oldArray[i - 1], newArray[j - 1])) {
        matches.unshift({ oldIndex: i - 1, newIndex: j - 1 });
        i--;
        j--;
      } else if (dp[i - 1][j] > dp[i][j - 1]) {
        i--;
      } else {
        j--;
      }
    }

    return matches;
  }

  private elementsEqual(a: any, b: any): boolean {
    // For paragraphs, compare text content
    if (a.runs && b.runs) {
      return a.runs.map((r: any) => r.text).join('') === 
             b.runs.map((r: any) => r.text).join('');
    }
    // For tables, compare structure
    if (a.rows && b.rows) {
      return a.rows.length === b.rows.length;
    }
    return false;
  }

  private hasStyleChange(oldPara: ParsedParagraph, newPara: ParsedParagraph): boolean {
    return oldPara.style !== newPara.style ||
           oldPara.alignment !== newPara.alignment ||
           JSON.stringify(oldPara.numbering) !== JSON.stringify(newPara.numbering);
  }

  private hasTableChanges(oldTable: ParsedTable, newTable: ParsedTable): boolean {
    if (oldTable.rows.length !== newTable.rows.length) return true;
    
    for (let i = 0; i < oldTable.rows.length; i++) {
      if (oldTable.rows[i].cells.length !== newTable.rows[i].cells.length) {
        return true;
      }
    }
    
    return false;
  }

  private formattingEqual(a: RunFormatting, b: RunFormatting): boolean {
    return a.bold === b.bold &&
           a.italic === b.italic &&
           a.underline === b.underline &&
           a.color === b.color &&
           a.fontSize === b.fontSize &&
           a.fontFamily === b.fontFamily;
  }
}
```

---

## 4. Diff Visualization Components

### 4.1 Side-by-Side Diff Viewer

```typescript
// src/components/diff/SideBySideDiffViewer.tsx
import React, { useState } from 'react';
import { DocumentChange, ParsedDocument } from '@/types';

interface SideBySideDiffViewerProps {
  oldDocument: ParsedDocument;
  newDocument: ParsedDocument;
  changes: DocumentChange[];
  onCommentClick?: (position: CommentPosition) => void;
}

export const SideBySideDiffViewer: React.FC<SideBySideDiffViewerProps> = ({
  oldDocument,
  newDocument,
  changes,
  onCommentClick,
}) => {
  const [syncScroll, setSyncScroll] = useState(true);

  return (
    <div className="diff-viewer side-by-side">
      <DiffToolbar 
        syncScroll={syncScroll}
        onSyncScrollChange={setSyncScroll}
      />
      <div className="diff-content">
        <DiffPanel
          title="Original"
          document={oldDocument}
          changes={changes}
          side="old"
          onCommentClick={onCommentClick}
          syncScroll={syncScroll}
        />
        <DiffPanel
          title="Modified"
          document={newDocument}
          changes={changes}
          side="new"
          onCommentClick={onCommentClick}
          syncScroll={syncScroll}
        />
      </div>
    </div>
  );
};

interface DiffPanelProps {
  title: string;
  document: ParsedDocument;
  changes: DocumentChange[];
  side: 'old' | 'new';
  onCommentClick?: (position: CommentPosition) => void;
  syncScroll: boolean;
}

const DiffPanel: React.FC<DiffPanelProps> = ({
  title,
  document,
  changes,
  side,
  onCommentClick,
  syncScroll,
}) => {
  const panelRef = React.useRef<HTMLDivElement>(null);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (!syncScroll) return;
    // Sync scroll with other panel
    const otherPanel = document.querySelector(
      `.diff-panel.${side === 'old' ? 'new' : 'old'}`
    ) as HTMLDivElement;
    if (otherPanel) {
      otherPanel.scrollTop = e.currentTarget.scrollTop;
      otherPanel.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  return (
    <div 
      ref={panelRef}
      className={`diff-panel ${side}`}
      onScroll={handleScroll}
    >
      <div className="diff-panel-header">
        <h3>{title}</h3>
      </div>
      <div className="diff-panel-content">
        {renderDiffContent(document, changes, side, onCommentClick)}
      </div>
    </div>
  );
};

const renderDiffContent = (
  document: ParsedDocument,
  changes: DocumentChange[],
  side: 'old' | 'new',
  onCommentClick?: (position: CommentPosition) => void
) => {
  const elements = mergeDocumentElements(document.paragraphs, document.tables);

  return elements.map((element, index) => {
    const change = changes.find(
      c => c.type === element.type && c.index === element.data.index
    );

    if (!change) {
      return (
        <DiffElement
          key={element.data.id}
          element={element.data}
          type={element.type}
          changeType="unchanged"
          onCommentClick={onCommentClick}
        />
      );
    }

    const showElement = 
      (side === 'old' && (change.changeType === 'deleted' || change.changeType === 'modified')) ||
      (side === 'new' && (change.changeType === 'added' || change.changeType === 'modified'));

    if (!showElement) return null;

    return (
      <DiffElement
        key={element.data.id}
        element={side === 'old' ? change.oldContent : change.newContent}
        type={element.type}
        changeType={change.changeType}
        changes={change.changes}
        onCommentClick={onCommentClick}
      />
    );
  });
};
```

### 4.2 Unified Diff Viewer

```typescript
// src/components/diff/UnifiedDiffViewer.tsx
import React from 'react';
import { DocumentChange, ParsedDocument } from '@/types';

interface UnifiedDiffViewerProps {
  oldDocument: ParsedDocument;
  newDocument: ParsedDocument;
  changes: DocumentChange[];
  onCommentClick?: (position: CommentPosition) => void;
}

export const UnifiedDiffViewer: React.FC<UnifiedDiffViewerProps> = ({
  oldDocument,
  newDocument,
  changes,
  onCommentClick,
}) => {
  return (
    <div className="diff-viewer unified">
      <DiffToolbar />
      <div className="diff-content">
        {renderUnifiedDiff(oldDocument, newDocument, changes, onCommentClick)}
      </div>
    </div>
  );
};

const renderUnifiedDiff = (
  oldDocument: ParsedDocument,
  newDocument: ParsedDocument,
  changes: DocumentChange[],
  onCommentClick?: (position: CommentPosition) => void
) => {
  const oldElements = mergeDocumentElements(oldDocument.paragraphs, oldDocument.tables);
  const newElements = mergeDocumentElements(newDocument.paragraphs, newDocument.tables);

  const result: React.ReactNode[] = [];
  let oldIndex = 0;
  let newIndex = 0;

  // Merge changes into a unified view
  for (const change of changes) {
    // Add unchanged elements before this change
    while (oldIndex < change.index && newIndex < change.index) {
      result.push(
        <DiffElement
          key={`old-${oldElements[oldIndex].data.id}`}
          element={oldElements[oldIndex].data}
          type={oldElements[oldIndex].type}
          changeType="unchanged"
          onCommentClick={onCommentClick}
        />
      );
      oldIndex++;
      newIndex++;
    }

    // Render the change
    if (change.changeType === 'deleted') {
      result.push(
        <DiffElement
          key={`del-${change.oldContent.id}`}
          element={change.oldContent}
          type={change.type}
          changeType="deleted"
          onCommentClick={onCommentClick}
        />
      );
      oldIndex++;
    } else if (change.changeType === 'added') {
      result.push(
        <DiffElement
          key={`add-${change.newContent.id}`}
          element={change.newContent}
          type={change.type}
          changeType="added"
          onCommentClick={onCommentClick}
        />
      );
      newIndex++;
    } else if (change.changeType === 'modified') {
      result.push(
        <DiffElement
          key={`mod-old-${change.oldContent.id}`}
          element={change.oldContent}
          type={change.type}
          changeType="deleted"
          onCommentClick={onCommentClick}
        />
      );
      result.push(
        <DiffElement
          key={`mod-new-${change.newContent.id}`}
          element={change.newContent}
          type={change.type}
          changeType="added"
          changes={change.changes}
          onCommentClick={onCommentClick}
        />
      );
      oldIndex++;
      newIndex++;
    }
  }

  // Add remaining unchanged elements
  while (oldIndex < oldElements.length && newIndex < newElements.length) {
    result.push(
      <DiffElement
        key={`end-${oldElements[oldIndex].data.id}`}
        element={oldElements[oldIndex].data}
        type={oldElements[oldIndex].type}
        changeType="unchanged"
        onCommentClick={onCommentClick}
      />
    );
    oldIndex++;
    newIndex++;
  }

  return result;
};
```

### 4.3 Diff Element Component

```typescript
// src/components/diff/DiffElement.tsx
import React from 'react';

interface DiffElementProps {
  element: ParsedParagraph | ParsedTable;
  type: 'paragraph' | 'table';
  changeType: 'added' | 'deleted' | 'modified' | 'unchanged';
  changes?: RunChange[];
  onCommentClick?: (position: CommentPosition) => void;
}

export const DiffElement: React.FC<DiffElementProps> = ({
  element,
  type,
  changeType,
  changes,
  onCommentClick,
}) => {
  const className = `diff-element diff-${changeType}`;

  if (type === 'paragraph') {
    return (
      <div className={className} data-element-id={element.id}>
        <DiffParagraph
          paragraph={element as ParsedParagraph}
          changeType={changeType}
          changes={changes}
          onCommentClick={onCommentClick}
        />
      </div>
    );
  } else {
    return (
      <div className={className} data-element-id={element.id}>
        <DiffTable
          table={element as ParsedTable}
          changeType={changeType}
          onCommentClick={onCommentClick}
        />
      </div>
    );
  }
};

const DiffParagraph: React.FC<{
  paragraph: ParsedParagraph;
  changeType: 'added' | 'deleted' | 'modified' | 'unchanged';
  changes?: RunChange[];
  onCommentClick?: (position: CommentPosition) => void;
}> = ({ paragraph, changeType, changes, onCommentClick }) => {
  return (
    <div className="diff-paragraph">
      {changeType !== 'unchanged' && (
        <div className="diff-marker">
          {changeType === 'added' && <span className="marker-add">+</span>}
          {changeType === 'deleted' && <span className="marker-delete">-</span>}
          {changeType === 'modified' && <span className="marker-mod">~</span>}
        </div>
      )}
      <div className="paragraph-content">
        {changes && changes.length > 0 ? (
          <DiffRuns runs={paragraph.runs} changes={changes} onCommentClick={onCommentClick} />
        ) : (
          <Runs runs={paragraph.runs} onCommentClick={onCommentClick} />
        )}
      </div>
    </div>
  );
};

const DiffRuns: React.FC<{
  runs: ParsedRun[];
  changes: RunChange[];
  onCommentClick?: (position: CommentPosition) => void;
}> = ({ runs, changes, onCommentClick }) => {
  let offset = 0;

  return (
    <>
      {runs.map((run, runIndex) => {
        const runChanges = changes.filter(
          c => c.offset >= offset && c.offset < offset + run.text.length
        );

        if (runChanges.length === 0) {
          offset += run.text.length;
          return <Run key={run.id} run={run} onCommentClick={onCommentClick} />;
        }

        // Render run with inline changes
        const result: React.ReactNode[] = [];
        let runOffset = 0;

        for (const change of runChanges) {
          // Text before change
          if (change.offset > offset) {
            const beforeText = run.text.substring(runOffset, change.offset - offset);
            result.push(
              <Run
                key={`${run.id}-before-${change.offset}`}
                run={{ ...run, text: beforeText }}
                onCommentClick={onCommentClick}
              />
            );
            runOffset = change.offset - offset;
          }

          // Changed text
          const changeText = run.text.substring(runOffset, runOffset + change.length);
          result.push(
            <span
              key={`${run.id}-change-${change.offset}`}
              className={`diff-inline diff-${change.type}`}
              onClick={() => onCommentClick?.({
                paragraph: 0,
                offset: change.offset,
                length: change.length,
              })}
            >
              {changeText}
            </span>
          );
          runOffset += change.length;
        }

        // Text after last change
        if (runOffset < run.text.length) {
          result.push(
            <Run
              key={`${run.id}-after`}
              run={{ ...run, text: run.text.substring(runOffset) }}
              onCommentClick={onCommentClick}
            />
          );
        }

        offset += run.text.length;
        return <React.Fragment key={run.id}>{result}</React.Fragment>;
      })}
    </>
  );
};

const Runs: React.FC<{
  runs: ParsedRun[];
  onCommentClick?: (position: CommentPosition) => void;
}> = ({ runs, onCommentClick }) => {
  return (
    <>
      {runs.map((run, index) => (
        <Run key={run.id} run={run} onCommentClick={onCommentClick} />
      ))}
    </>
  );
};

const Run: React.FC<{
  run: ParsedRun;
  onCommentClick?: (position: CommentPosition) => void;
}> = ({ run, onCommentClick }) => {
  const style: React.CSSProperties = {
    fontWeight: run.bold ? 'bold' : 'normal',
    fontStyle: run.italic ? 'italic' : 'normal',
    textDecoration: run.underline ? 'underline' : 'none',
    color: run.color || undefined,
    fontSize: run.fontSize ? `${run.fontSize}px` : undefined,
    fontFamily: run.fontFamily || undefined,
  };

  return (
    <span
      className="run"
      style={style}
      onClick={() => onCommentClick?.({
        paragraph: 0,
        offset: 0,
        length: run.text.length,
      })}
    >
      {run.text}
    </span>
  );
};

const DiffTable: React.FC<{
  table: ParsedTable;
  changeType: 'added' | 'deleted' | 'modified' | 'unchanged';
  onCommentClick?: (position: CommentPosition) => void;
}> = ({ table, changeType, onCommentClick }) => {
  return (
    <div className="diff-table">
      {changeType !== 'unchanged' && (
        <div className="diff-marker">
          {changeType === 'added' && <span className="marker-add">+</span>}
          {changeType === 'deleted' && <span className="marker-delete">-</span>}
          {changeType === 'modified' && <span className="marker-mod">~</span>}
        </div>
      )}
      <table className="table-content">
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell) => (
                <td
                  key={cell.id}
                  colSpan={cell.colspan}
                  rowSpan={cell.rowspan}
                >
                  {cell.paragraphs.map((para) => (
                    <DiffParagraph
                      key={para.id}
                      paragraph={para}
                      changeType="unchanged"
                      onCommentClick={onCommentClick}
                    />
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
```

### 4.4 Diff Toolbar

```typescript
// src/components/diff/DiffToolbar.tsx
import React from 'react';

interface DiffToolbarProps {
  syncScroll?: boolean;
  onSyncScrollChange?: (sync: boolean) => void;
  viewMode?: 'side-by-side' | 'unified';
  onViewModeChange?: (mode: 'side-by-side' | 'unified') => void;
}

export const DiffToolbar: React.FC<DiffToolbarProps> = ({
  syncScroll = true,
  onSyncScrollChange,
  viewMode = 'side-by-side',
  onViewModeChange,
}) => {
  return (
    <div className="diff-toolbar">
      <div className="toolbar-group">
        <button
          className={`toolbar-btn ${viewMode === 'side-by-side' ? 'active' : ''}`}
          onClick={() => onViewModeChange?.('side-by-side')}
          title="Side by side view"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M1 3h6v10H1V3zm8 0h6v10H9V3z"/>
          </svg>
          Side by Side
        </button>
        <button
          className={`toolbar-btn ${viewMode === 'unified' ? 'active' : ''}`}
          onClick={() => onViewModeChange?.('unified')}
          title="Unified view"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M1 3h14v10H1V3z"/>
          </svg>
          Unified
        </button>
      </div>

      {onSyncScrollChange && (
        <div className="toolbar-group">
          <label className="toolbar-toggle">
            <input
              type="checkbox"
              checked={syncScroll}
              onChange={(e) => onSyncScrollChange(e.target.checked)}
            />
            Sync Scroll
          </label>
        </div>
      )}

      <div className="toolbar-group">
        <button
          className="toolbar-btn"
          onClick={() => window.print()}
          title="Print diff"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M2 5h12v6H2V5zm0 7h12v2H2v-2zm2-9h8v1H4V3z"/>
          </svg>
          Print
        </button>
        <button
          className="toolbar-btn"
          onClick={() => {/* Download logic */}}
          title="Download as PDF"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M8 1L4 5h2v5h4V5h2L8 1zM2 12v2h12v-2H2z"/>
          </svg>
          Export
        </button>
      </div>

      <div className="toolbar-group">
        <span className="diff-stats">
          <span className="stat-added">+0</span>
          <span className="stat-deleted">-0</span>
          <span className="stat-modified">~0</span>
        </span>
      </div>
    </div>
  );
};
```

---

## 5. Inline Commenting System

### 5.1 Comment Position Tracking

```typescript
// src/types/comments.ts
export interface CommentPosition {
  paragraph: number;
  offset: number;
  length: number;
  runId?: string;
}

export interface InlineComment {
  id: string;
  content: string;
  position: CommentPosition;
  author: User;
  resolved: boolean;
  resolvedBy?: User;
  resolvedAt?: Date;
  createdAt: Date;
  replies: CommentReply[];
}

export interface CommentReply {
  id: string;
  content: string;
  author: User;
  createdAt: Date;
}
```

### 5.2 Comment Marker Component

```typescript
// src/components/comments/CommentMarker.tsx
import React, { useState } from 'react';

interface CommentMarkerProps {
  position: CommentPosition;
  comments: InlineComment[];
  onAddComment: (position: CommentPosition) => void;
  onResolveComment: (commentId: string) => void;
}

export const CommentMarker: React.FC<CommentMarkerProps> = ({
  position,
  comments,
  onAddComment,
  onResolveComment,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const unresolvedComments = comments.filter(c => !c.resolved);

  return (
    <span className="comment-marker-wrapper">
      <span
        className={`comment-indicator ${unresolvedComments.length > 0 ? 'has-comments' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        title={`${unresolvedComments.length} comment(s)`}
      >
        {unresolvedComments.length > 0 && (
          <span className="comment-count">{unresolvedComments.length}</span>
        )}
      </span>

      {isOpen && (
        <CommentPopover
          position={position}
          comments={comments}
          onClose={() => setIsOpen(false)}
          onAddComment={() => {
            onAddComment(position);
            setIsOpen(false);
          }}
          onResolveComment={onResolveComment}
        />
      )}
    </span>
  );
};

const CommentPopover: React.FC<{
  position: CommentPosition;
  comments: InlineComment[];
  onClose: () => void;
  onAddComment: () => void;
  onResolveComment: (commentId: string) => void;
}> = ({ position, comments, onClose, onAddComment, onResolveComment }) => {
  return (
    <div className="comment-popover">
      <div className="comment-popover-header">
        <h4>Comments</h4>
        <button onClick={onClose} className="close-btn">×</button>
      </div>

      <div className="comment-list">
        {comments.map((comment) => (
          <CommentItem
            key={comment.id}
            comment={comment}
            onResolve={() => onResolveComment(comment.id)}
          />
        ))}
      </div>

      <button onClick={onAddComment} className="add-comment-btn">
        + Add Comment
      </button>
    </div>
  );
};

const CommentItem: React.FC<{
  comment: InlineComment;
  onResolve: () => void;
}> = ({ comment, onResolve }) => {
  return (
    <div className={`comment-item ${comment.resolved ? 'resolved' : ''}`}>
      <div className="comment-header">
        <span className="comment-author">{comment.author.name}</span>
        <span className="comment-date">
          {formatDate(comment.createdAt)}
        </span>
      </div>
      <div className="comment-content">{comment.content}</div>

      {comment.replies.length > 0 && (
        <div className="comment-replies">
          {comment.replies.map((reply) => (
            <div key={reply.id} className="comment-reply">
              <span className="reply-author">{reply.author.name}</span>
              <span className="reply-content">{reply.content}</span>
            </div>
          ))}
        </div>
      )}

      {!comment.resolved && (
        <button onClick={onResolve} className="resolve-btn">
          Resolve
        </button>
      )}
    </div>
  );
};
```

---

## 6. Performance Considerations

### 6.1 Lazy Loading

```typescript
// src/components/documents/LazyDocumentLoader.tsx
import React, { useState, useRef, useEffect } from 'react';

interface LazyDocumentLoaderProps {
  documentId: string;
  versionId: string;
  children: (document: ParsedDocument) => React.ReactNode;
}

export const LazyDocumentLoader: React.FC<LazyDocumentLoaderProps> = ({
  documentId,
  versionId,
  children,
}) => {
  const [document, setDocument] = useState<ParsedDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const elementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !document && !loading) {
          loadDocument();
        }
      },
      { threshold: 0.1 }
    );

    if (elementRef.current) {
      observerRef.current.observe(elementRef.current);
    }

    return () => {
      observerRef.current?.disconnect();
    };
  }, [document, loading]);

  const loadDocument = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/documents/${documentId}/versions/${versionId}`);
      if (!response.ok) throw new Error('Failed to load document');
      const data = await response.json();
      setDocument(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  if (error) {
    return <div ref={elementRef} className="error-message">{error}</div>;
  }

  if (loading) {
    return <div ref={elementRef} className="loading-skeleton">Loading...</div>;
  }

  if (!document) {
    return <div ref={elementRef} className="placeholder">Scroll to load</div>;
  }

  return <>{children(document)}</>;
};
```

### 6.2 Virtual Scrolling for Large Documents

```typescript
// src/components/documents/VirtualDocumentViewer.tsx
import React, { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

interface VirtualDocumentViewerProps {
  document: ParsedDocument;
  changes?: DocumentChange[];
  onCommentClick?: (position: CommentPosition) => void;
}

export const VirtualDocumentViewer: React.FC<VirtualDocumentViewerProps> = ({
  document,
  changes,
  onCommentClick,
}) => {
  const parentRef = useRef<HTMLDivElement>(null);

  const elements = useMemo(
    () => mergeDocumentElements(document.paragraphs, document.tables),
    [document.paragraphs, document.tables]
  );

  const virtualizer = useVirtualizer({
    count: elements.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 50, // Estimated height per element
    overscan: 5,
  });

  return (
    <div ref={parentRef} className="virtual-document-viewer" style={{ height: '600px', overflow: 'auto' }}>
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const element = elements[virtualItem.index];
          const change = changes?.find(
            c => c.type === element.type && c.index === element.data.index
          );

          return (
            <div
              key={virtualItem.key}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualItem.start}px)`,
              }}
            >
              <DiffElement
                element={element.data}
                type={element.type}
                changeType={change?.changeType || 'unchanged'}
                changes={change?.changes}
                onCommentClick={onCommentClick}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
```

---

## 7. Testing Strategy

### 7.1 Unit Tests for Diff Generation

```typescript
// tests/unit/diff-generator.test.ts
import { describe, it, expect } from 'vitest';
import { DiffGenerator } from '@/server/services/diff-generator';

describe('DiffGenerator', () => {
  const generator = new DiffGenerator();

  it('should detect added paragraph', () => {
    const oldDoc = createMockDocument([{ text: 'Paragraph 1' }]);
    const newDoc = createMockDocument([
      { text: 'Paragraph 1' },
      { text: 'Paragraph 2' },
    ]);

    const changes = generator.generateDiff(oldDoc, newDoc);

    expect(changes).toHaveLength(1);
    expect(changes[0].changeType).toBe('added');
    expect(changes[0].newContent?.runs[0].text).toBe('Paragraph 2');
  });

  it('should detect deleted paragraph', () => {
    const oldDoc = createMockDocument([
      { text: 'Paragraph 1' },
      { text: 'Paragraph 2' },
    ]);
    const newDoc = createMockDocument([{ text: 'Paragraph 1' }]);

    const changes = generator.generateDiff(oldDoc, newDoc);

    expect(changes).toHaveLength(1);
    expect(changes[0].changeType).toBe('deleted');
    expect(changes[0].oldContent?.runs[0].text).toBe('Paragraph 2');
  });

  it('should detect modified paragraph', () => {
    const oldDoc = createMockDocument([{ text: 'Hello world' }]);
    const newDoc = createMockDocument([{ text: 'Hello there' }]);

    const changes = generator.generateDiff(oldDoc, newDoc);

    expect(changes).toHaveLength(1);
    expect(changes[0].changeType).toBe('modified');
    expect(changes[0].changes).toHaveLength(1);
    expect(changes[0].changes?.[0].type).toBe('modified');
  });

  it('should detect formatting changes', () => {
    const oldDoc = createMockDocument([{ text: 'Hello', bold: false }]);
    const newDoc = createMockDocument([{ text: 'Hello', bold: true }]);

    const changes = generator.generateDiff(oldDoc, newDoc);

    expect(changes).toHaveLength(1);
    expect(changes[0].changeType).toBe('modified');
    expect(changes[0].changes?.[0].oldFormatting?.bold).toBe(false);
    expect(changes[0].changes?.[0].newFormatting?.bold).toBe(true);
  });
});

function createMockDocument(paragraphs: Array<{ text: string; bold?: boolean }>) {
  return {
    id: 'test-doc',
    title: 'Test Document',
    paragraphs: paragraphs.map((p, i) => ({
      id: `para-${i}`,
      index: i,
      style: null,
      alignment: null,
      runs: [{
        id: `run-${i}`,
        text: p.text,
        bold: p.bold || false,
        italic: false,
        underline: false,
        color: null,
        fontSize: null,
        fontFamily: null,
      }],
      numbering: null,
    })),
    tables: [],
    metadata: {
      title: 'Test Document',
      author: 'Test Author',
      created: new Date(),
      modified: new Date(),
      pageCount: 1,
      wordCount: paragraphs.reduce((sum, p) => sum + p.text.split(' ').length, 0),
    },
    rawXml: '',
  };
}
```

---

## 8. Summary

This technical specification provides a comprehensive approach to:

1. **Document Parsing**: Robust parsing of DOCX files using the `docx` library, extracting paragraphs, runs, tables, and metadata
2. **Diff Generation**: Multi-level diff algorithm using LCS for paragraph matching and diff-match-patch for text changes
3. **Diff Visualization**: Side-by-side and unified diff views with change highlighting and inline commenting
4. **Performance**: Lazy loading and virtual scrolling for large documents
5. **Testing**: Comprehensive unit tests for diff generation logic

The system is designed to be:
- **Accurate**: Precise change detection at multiple levels
- **Performant**: Efficient algorithms and lazy loading
- **User-friendly**: Clear visual representation of changes
- **Extensible**: Easy to add new features and document types
