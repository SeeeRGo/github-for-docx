// User & Auth Types
export interface User {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Account {
  id: string;
  userId: string;
  type: string;
  provider: string;
  providerAccountId: string;
  refresh_token: string | null;
  access_token: string | null;
  expires_at: number | null;
  token_type: string | null;
  scope: string | null;
  id_token: string | null;
  session_state: string | null;
}

export interface Session {
  id: string;
  sessionToken: string;
  userId: string;
  expires: Date;
}

// Document Types
export interface Document {
  id: string;
  title: string;
  description: string | null;
  repositoryId: string;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
  versions?: DocumentVersion[];
  pullRequests?: PullRequest[];
  comments?: Comment[];
  repository?: Repository;
  author?: User;
}

export interface Repository {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
  documents?: Document[];
  branches?: Branch[];
  collaborators?: RepositoryCollaborator[];
  owner?: User;
}

export interface RepositoryCollaborator {
  id: string;
  repositoryId: string;
  userId: string;
  role: 'owner' | 'admin' | 'write' | 'read';
  createdAt: Date;
  repository?: Repository;
  user?: User;
}

// Version Control Types
export interface Branch {
  id: string;
  name: string;
  repositoryId: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
  pullRequests?: PullRequest[];
  repository?: Repository;
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  version: number;
  branchId: string;
  filePath: string;
  commitHash: string;
  commitMessage: string;
  authorId: string;
  parentVersionId: string | null;
  createdAt: Date;
  document?: Document;
  branch?: Branch;
  author?: User;
  parentVersion?: DocumentVersion;
  childVersions?: DocumentVersion[];
}

// Pull Request Types
export type PullRequestStatus = 'draft' | 'open' | 'merged' | 'closed' | 'conflict';
export type ReviewStatus = 'pending' | 'approved' | 'changes_requested' | 'commented';

export interface PullRequest {
  id: string;
  title: string;
  description: string | null;
  sourceBranchId: string;
  targetBranchId: string;
  documentId: string;
  authorId: string;
  status: PullRequestStatus;
  mergeable: boolean;
  conflicted: boolean;
  mergedAt: Date | null;
  mergedBy: string | null;
  closedAt: Date | null;
  closedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  sourceBranch?: Branch;
  targetBranch?: Branch;
  document?: Document;
  author?: User;
  reviews?: Review[];
  comments?: Comment[];
}

export interface Review {
  id: string;
  pullRequestId: string;
  reviewerId: string;
  status: ReviewStatus;
  body: string | null;
  createdAt: Date;
  updatedAt: Date;
  pullRequest?: PullRequest;
  reviewer?: User;
}

// Comment Types
export interface Comment {
  id: string;
  content: string;
  documentId: string;
  pullRequestId: string | null;
  authorId: string;
  parentCommentId: string | null;
  resolved: boolean;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  position: string | null; // JSON string
  createdAt: Date;
  updatedAt: Date;
  document?: Document;
  pullRequest?: PullRequest;
  author?: User;
  parentComment?: Comment;
  replies?: Comment[];
}

// Document Parsing Types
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

// Diff Types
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

// Comment Position Types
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

// Notification Types
export type NotificationType =
  | 'pull_request_review_requested'
  | 'review_submitted'
  | 'all_reviews_submitted'
  | 'pull_request_merged'
  | 'pull_request_closed'
  | 'comment_added'
  | 'comment_resolved'
  | 'mention';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  read: boolean;
  createdAt: Date;
  metadata?: Record<string, any>;
}

// UI Types
export type ViewMode = 'view' | 'edit' | 'diff';
export type DiffViewMode = 'side-by-side' | 'unified';

export interface DocumentElement {
  type: 'paragraph' | 'table';
  data: ParsedParagraph | ParsedTable;
}
