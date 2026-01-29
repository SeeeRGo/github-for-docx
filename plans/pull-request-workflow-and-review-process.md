# Pull Request Workflow and Review Process - Technical Specification

## Overview

This document provides detailed technical specifications for the pull request (PR) workflow and review process in the GitHub-like DOCX collaboration platform. This system enables teams to collaborate on document changes through a structured review process similar to code review workflows.

---

## 1. Pull Request Lifecycle

### 1.1 PR States

```typescript
// src/types/pull-request.ts
export type PullRequestStatus = 
  | 'draft'      // Work in progress, not ready for review
  | 'open'       // Ready for review
  | 'merged'     // Successfully merged
  | 'closed'     // Closed without merging
  | 'conflict'   // Merge conflicts detected

export type ReviewStatus = 
  | 'pending'    // Review requested, not yet started
  | 'commented'  // Reviewer has commented but not approved
  | 'approved'   // Reviewer approved the changes
  | 'changes_requested' // Reviewer requested changes

export interface PullRequest {
  id: string;
  title: string;
  description: string;
  sourceBranch: Branch;
  targetBranch: Branch;
  document: Document;
  author: User;
  status: PullRequestStatus;
  reviews: Review[];
  comments: Comment[];
  mergeable: boolean;
  conflicted: boolean;
  createdAt: Date;
  updatedAt: Date;
  mergedAt?: Date;
  mergedBy?: User;
  closedAt?: Date;
  closedBy?: User;
}

export interface Review {
  id: string;
  pullRequest: PullRequest;
  reviewer: User;
  status: ReviewStatus;
  body?: string;
  createdAt: Date;
  updatedAt: Date;
}
```

### 1.2 State Transition Diagram

```mermaid
stateDiagram-v2
    [*] --> Draft: Create PR
    Draft --> Open: Ready for Review
    Open --> Merged: Merge (all approved)
    Open --> Closed: Close without merge
    Open --> Conflict: Merge conflicts
    Conflict --> Open: Resolve conflicts
    Conflict --> Closed: Give up
    Merged --> [*]
    Closed --> [*]
    
    note right of Open
        Can be reopened
        if needed
    end note
```

---

## 2. Pull Request Creation Flow

### 2.1 PR Creation Process

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant API
    participant Service
    participant DB
    
    User->>UI: Click "New Pull Request"
    UI->>API: GET /api/repositories/:id/branches
    API->>DB: Query branches
    DB-->>API: Branches list
    API-->>UI: Branches
    
    User->>UI: Select source and target branches
    User->>UI: Enter title and description
    User->>UI: Select reviewers
    User->>UI: Click "Create PR"
    
    UI->>API: POST /api/pull-requests
    API->>Service: createPullRequest()
    Service->>DB: Create PR record
    Service->>DB: Create review requests
    Service->>Service: Check mergeability
    Service->>DB: Update PR status
    DB-->>Service: PR created
    Service-->>API: PR data
    API-->>UI: PR created
    UI-->>User: Redirect to PR page
    
    Service->>Service: Send notifications to reviewers
```

### 2.2 PR Creation API

```typescript
// src/server/api/routers/pull-requests.ts
import { z } from 'zod';
import { router, publicProcedure, protectedProcedure } from '../root';
import { prisma } from '@/lib/prisma';
import { PullRequestService } from '@/server/services/pull-request-service';

const pullRequestService = new PullRequestService();

export const pullRequestRouter = router({
  // Create a new pull request
  create: protectedProcedure
    .input(z.object({
      repositoryId: z.string(),
      documentId: z.string(),
      sourceBranchId: z.string(),
      targetBranchId: z.string(),
      title: z.string().min(1).max(200),
      description: z.string().max(5000).optional(),
      reviewerIds: z.array(z.string()).optional(),
      isDraft: z.boolean().default(false),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      
      // Verify user has write access to repository
      const hasAccess = await pullRequestService.verifyRepositoryAccess(
        input.repositoryId,
        userId,
        'write'
      );
      
      if (!hasAccess) {
        throw new Error('You do not have permission to create pull requests');
      }

      // Create the pull request
      const pullRequest = await pullRequestService.createPullRequest({
        ...input,
        authorId: userId,
      });

      // Send notifications to reviewers
      if (input.reviewerIds && input.reviewerIds.length > 0) {
        await pullRequestService.notifyReviewers(pullRequest.id, input.reviewerIds);
      }

      return pullRequest;
    }),

  // Get pull request details
  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      return pullRequestService.getPullRequestById(input.id);
    }),

  // List pull requests for a repository
  list: publicProcedure
    .input(z.object({
      repositoryId: z.string(),
      status: z.enum(['open', 'closed', 'merged', 'all']).default('open'),
      authorId: z.string().optional(),
      reviewerId: z.string().optional(),
      page: z.number().min(1).default(1),
      limit: z.number().min(1).max(100).default(20),
    }))
    .query(async ({ input }) => {
      return pullRequestService.listPullRequests(input);
    }),

  // Update pull request
  update: protectedProcedure
    .input(z.object({
      id: z.string(),
      title: z.string().min(1).max(200).optional(),
      description: z.string().max(5000).optional(),
      status: z.enum(['open', 'closed', 'draft']).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      
      return pullRequestService.updatePullRequest(input.id, input, userId);
    }),

  // Merge pull request
  merge: protectedProcedure
    .input(z.object({
      id: z.string(),
      commitMessage: z.string().optional(),
      deleteSourceBranch: z.boolean().default(false),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      
      return pullRequestService.mergePullRequest(input.id, {
        userId,
        commitMessage: input.commitMessage,
        deleteSourceBranch: input.deleteSourceBranch,
      });
    }),

  // Close pull request
  close: protectedProcedure
    .input(z.object({
      id: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      
      return pullRequestService.closePullRequest(input.id, userId);
    }),

  // Reopen pull request
  reopen: protectedProcedure
    .input(z.object({
      id: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      
      return pullRequestService.reopenPullRequest(input.id, userId);
    }),
});
```

### 2.3 Pull Request Service

```typescript
// src/server/services/pull-request-service.ts
import { prisma } from '@/lib/prisma';
import { DiffGenerator } from './diff-generator';
import { DocumentParser } from './document-parser';
import { NotificationService } from './notification-service';

export class PullRequestService {
  private diffGenerator: DiffGenerator;
  private documentParser: DocumentParser;
  private notificationService: NotificationService;

  constructor() {
    this.diffGenerator = new DiffGenerator();
    this.documentParser = new DocumentParser();
    this.notificationService = new NotificationService();
  }

  /**
   * Create a new pull request
   */
  async createPullRequest(data: {
    repositoryId: string;
    documentId: string;
    sourceBranchId: string;
    targetBranchId: string;
    title: string;
    description?: string;
    authorId: string;
    reviewerIds?: string[];
    isDraft?: boolean;
  }) {
    // Verify branches exist
    const [sourceBranch, targetBranch] = await Promise.all([
      prisma.branch.findUnique({
        where: { id: data.sourceBranchId },
        include: { repository: true },
      }),
      prisma.branch.findUnique({
        where: { id: data.targetBranchId },
        include: { repository: true },
      }),
    ]);

    if (!sourceBranch || !targetBranch) {
      throw new Error('One or both branches not found');
    }

    if (sourceBranch.repositoryId !== targetBranch.repositoryId) {
      throw new Error('Branches must be in the same repository');
    }

    // Get document versions for both branches
    const [sourceVersion, targetVersion] = await Promise.all([
      prisma.documentVersion.findFirst({
        where: {
          documentId: data.documentId,
          branchId: data.sourceBranchId,
        },
        orderBy: { version: 'desc' },
      }),
      prisma.documentVersion.findFirst({
        where: {
          documentId: data.documentId,
          branchId: data.targetBranchId,
        },
        orderBy: { version: 'desc' },
      }),
    ]);

    if (!sourceVersion) {
      throw new Error('No document version found in source branch');
    }

    // Create pull request
    const pullRequest = await prisma.pullRequest.create({
      data: {
        title: data.title,
        description: data.description,
        sourceBranchId: data.sourceBranchId,
        targetBranchId: data.targetBranchId,
        documentId: data.documentId,
        authorId: data.authorId,
        status: data.isDraft ? 'draft' : 'open',
      },
      include: {
        sourceBranch: true,
        targetBranch: true,
        document: true,
        author: true,
      },
    });

    // Create review requests
    if (data.reviewerIds && data.reviewerIds.length > 0) {
      await prisma.review.createMany({
        data: data.reviewerIds.map(reviewerId => ({
          pullRequestId: pullRequest.id,
          reviewerId,
          status: 'pending',
        })),
      });
    }

    // Check mergeability
    const mergeable = await this.checkMergeability(pullRequest.id);
    
    if (!mergeable.mergeable) {
      await prisma.pullRequest.update({
        where: { id: pullRequest.id },
        data: { 
          conflicted: true,
          status: 'conflict',
        },
      });
    }

    return pullRequest;
  }

  /**
   * Check if a pull request can be merged
   */
  async checkMergeability(pullRequestId: string): Promise<{
    mergeable: boolean;
    conflicts?: any[];
  }> {
    const pullRequest = await prisma.pullRequest.findUnique({
      where: { id: pullRequestId },
      include: {
        sourceBranch: true,
        targetBranch: true,
        document: true,
      },
    });

    if (!pullRequest) {
      throw new Error('Pull request not found');
    }

    // Get latest versions from both branches
    const [sourceVersion, targetVersion] = await Promise.all([
      prisma.documentVersion.findFirst({
        where: {
          documentId: pullRequest.documentId,
          branchId: pullRequest.sourceBranchId,
        },
        orderBy: { version: 'desc' },
      }),
      prisma.documentVersion.findFirst({
        where: {
          documentId: pullRequest.documentId,
          branchId: pullRequest.targetBranchId,
        },
        orderBy: { version: 'desc' },
      }),
    ]);

    if (!sourceVersion || !targetVersion) {
      return { mergeable: false };
    }

    // Check if source branch is ahead of target
    if (sourceVersion.parentVersionId !== targetVersion.id) {
      // Need to check for conflicts
      const conflicts = await this.detectConflicts(
        sourceVersion,
        targetVersion
      );

      if (conflicts.length > 0) {
        return { mergeable: false, conflicts };
      }
    }

    return { mergeable: true };
  }

  /**
   * Detect merge conflicts between two versions
   */
  private async detectConflicts(
    sourceVersion: DocumentVersion,
    targetVersion: DocumentVersion
  ): Promise<any[]> {
    // Parse both documents
    const [sourceDoc, targetDoc] = await Promise.all([
      this.parseDocumentVersion(sourceVersion),
      this.parseDocumentVersion(targetVersion),
    ]);

    // Generate diff
    const changes = this.diffGenerator.generateDiff(targetDoc, sourceDoc);

    // Check for conflicts (same paragraph modified in both)
    const conflicts: any[] = [];

    for (const change of changes) {
      if (change.changeType === 'modified') {
        // Check if the same paragraph was modified in both branches
        // This is a simplified conflict detection
        conflicts.push({
          type: 'paragraph_conflict',
          index: change.index,
          message: 'Paragraph modified in both branches',
        });
      }
    }

    return conflicts;
  }

  /**
   * Merge a pull request
   */
  async mergePullRequest(
    pullRequestId: string,
    options: {
      userId: string;
      commitMessage?: string;
      deleteSourceBranch?: boolean;
    }
  ) {
    const pullRequest = await prisma.pullRequest.findUnique({
      where: { id: pullRequestId },
      include: {
        sourceBranch: true,
        targetBranch: true,
        document: true,
        reviews: true,
      },
    });

    if (!pullRequest) {
      throw new Error('Pull request not found');
    }

    // Verify user has permission to merge
    const hasAccess = await this.verifyRepositoryAccess(
      pullRequest.document.repositoryId,
      options.userId,
      'write'
    );

    if (!hasAccess) {
      throw new Error('You do not have permission to merge this pull request');
    }

    // Check if PR is mergeable
    const { mergeable } = await this.checkMergeability(pullRequestId);
    if (!mergeable) {
      throw new Error('Pull request has conflicts and cannot be merged');
    }

    // Check if all required reviews are approved
    const requiredReviews = pullRequest.reviews.filter(r => r.status !== 'approved');
    if (requiredReviews.length > 0) {
      throw new Error('All reviews must be approved before merging');
    }

    // Get source version
    const sourceVersion = await prisma.documentVersion.findFirst({
      where: {
        documentId: pullRequest.documentId,
        branchId: pullRequest.sourceBranchId,
      },
      orderBy: { version: 'desc' },
    });

    if (!sourceVersion) {
      throw new Error('Source version not found');
    }

    // Create new version in target branch
    const newVersion = await prisma.documentVersion.create({
      data: {
        documentId: pullRequest.documentId,
        branchId: pullRequest.targetBranchId,
        version: await this.getNextVersionNumber(
          pullRequest.documentId,
          pullRequest.targetBranchId
        ),
        filePath: sourceVersion.filePath,
        commitHash: this.generateCommitHash(),
        commitMessage: options.commitMessage || `Merge PR #${pullRequest.id}: ${pullRequest.title}`,
        authorId: options.userId,
        parentVersionId: sourceVersion.parentVersionId,
      },
    });

    // Update pull request status
    await prisma.pullRequest.update({
      where: { id: pullRequestId },
      data: {
        status: 'merged',
        mergedAt: new Date(),
        mergedBy: options.userId,
      },
    });

    // Delete source branch if requested
    if (options.deleteSourceBranch) {
      await prisma.branch.delete({
        where: { id: pullRequest.sourceBranchId },
      });
    }

    // Send notifications
    await this.notificationService.notifyPullRequestMerged(pullRequest.id);

    return newVersion;
  }

  /**
   * Close a pull request
   */
  async closePullRequest(pullRequestId: string, userId: string) {
    const pullRequest = await prisma.pullRequest.findUnique({
      where: { id: pullRequestId },
    });

    if (!pullRequest) {
      throw new Error('Pull request not found');
    }

    // Only author or repository admin can close
    const isAuthor = pullRequest.authorId === userId;
    const isAdmin = await this.verifyRepositoryAccess(
      pullRequest.document.repositoryId,
      userId,
      'admin'
    );

    if (!isAuthor && !isAdmin) {
      throw new Error('You do not have permission to close this pull request');
    }

    return prisma.pullRequest.update({
      where: { id: pullRequestId },
      data: {
        status: 'closed',
        closedAt: new Date(),
        closedBy: userId,
      },
    });
  }

  /**
   * Reopen a closed pull request
   */
  async reopenPullRequest(pullRequestId: string, userId: string) {
    const pullRequest = await prisma.pullRequest.findUnique({
      where: { id: pullRequestId },
    });

    if (!pullRequest) {
      throw new Error('Pull request not found');
    }

    if (pullRequest.status !== 'closed') {
      throw new Error('Only closed pull requests can be reopened');
    }

    // Only author can reopen
    if (pullRequest.authorId !== userId) {
      throw new Error('Only the author can reopen this pull request');
    }

    // Check mergeability again
    const { mergeable } = await this.checkMergeability(pullRequestId);

    return prisma.pullRequest.update({
      where: { id: pullRequestId },
      data: {
        status: mergeable ? 'open' : 'conflict',
        conflicted: !mergeable,
      },
    });
  }

  /**
   * Notify reviewers about a new pull request
   */
  async notifyReviewers(pullRequestId: string, reviewerIds: string[]) {
    const pullRequest = await prisma.pullRequest.findUnique({
      where: { id: pullRequestId },
      include: {
        document: true,
        author: true,
      },
    });

    if (!pullRequest) return;

    for (const reviewerId of reviewerIds) {
      await this.notificationService.sendNotification({
        userId: reviewerId,
        type: 'pull_request_review_requested',
        title: `Review requested: ${pullRequest.title}`,
        message: `${pullRequest.author.name} requested your review on "${pullRequest.document.title}"`,
        actionUrl: `/pull-requests/${pullRequest.id}`,
        metadata: {
          pullRequestId: pullRequest.id,
          documentId: pullRequest.documentId,
        },
      });
    }
  }

  /**
   * Verify repository access
   */
  private async verifyRepositoryAccess(
    repositoryId: string,
    userId: string,
    requiredRole: 'read' | 'write' | 'admin'
  ): Promise<boolean> {
    const collaborator = await prisma.repositoryCollaborator.findUnique({
      where: {
        repositoryId_userId: {
          repositoryId,
          userId,
        },
      },
    });

    if (!collaborator) return false;

    const roleHierarchy = { read: 1, write: 2, admin: 3 };
    return roleHierarchy[collaborator.role] >= roleHierarchy[requiredRole];
  }

  /**
   * Get next version number for a document in a branch
   */
  private async getNextVersionNumber(
    documentId: string,
    branchId: string
  ): Promise<number> {
    const lastVersion = await prisma.documentVersion.findFirst({
      where: {
        documentId,
        branchId,
      },
      orderBy: { version: 'desc' },
    });

    return (lastVersion?.version || 0) + 1;
  }

  /**
   * Generate a unique commit hash
   */
  private generateCommitHash(): string {
    return Math.random().toString(36).substring(2, 15) +
           Math.random().toString(36).substring(2, 15);
  }

  /**
   * Parse a document version
   */
  private async parseDocumentVersion(version: DocumentVersion): Promise<ParsedDocument> {
    const buffer = await fs.readFile(version.filePath);
    return this.documentParser.parseDocument(buffer);
  }
}
```

---

## 3. Review Process

### 3.1 Review Workflow

```mermaid
sequenceDiagram
    participant Reviewer
    participant UI
    participant API
    participant Service
    participant DB
    participant Author
    
    Reviewer->>UI: Open PR
    UI->>API: GET /api/pull-requests/:id
    API->>DB: Query PR with diff
    DB-->>API: PR data
    API-->>UI: PR with diff
    
    Reviewer->>UI: Review changes
    Reviewer->>UI: Add inline comments
    UI->>API: POST /api/comments
    API->>DB: Create comment
    API->>Service: Notify author
    Service-->>Author: Notification
    
    Reviewer->>UI: Submit review
    UI->>API: POST /api/reviews
    API->>DB: Create/update review
    API->>Service: Notify author
    Service-->>Author: Notification
    
    alt Review approved
        Author->>UI: See all reviews approved
        Author->>UI: Click "Merge"
        UI->>API: POST /api/pull-requests/:id/merge
        API->>Service: Merge PR
        Service->>DB: Update PR status
        Service->>DB: Create new version
        Service-->>UI: Success
    else Changes requested
        Author->>UI: See changes requested
        Author->>UI: Make changes
        Author->>UI: Push new commit
        UI->>API: POST /api/commits
        API->>DB: Create new version
        API->>Service: Notify reviewers
        Service-->>Reviewer: Notification
    end
```

### 3.2 Review API

```typescript
// src/server/api/routers/reviews.ts
import { z } from 'zod';
import { router, protectedProcedure } from '../root';
import { ReviewService } from '@/server/services/review-service';

const reviewService = new ReviewService();

export const reviewRouter = router({
  // Submit or update a review
  submit: protectedProcedure
    .input(z.object({
      pullRequestId: z.string(),
      status: z.enum(['approved', 'changes_requested', 'commented']),
      body: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      
      return reviewService.submitReview({
        ...input,
        reviewerId: userId,
      });
    }),

  // Get reviews for a pull request
  getByPullRequest: publicProcedure
    .input(z.object({ pullRequestId: z.string() }))
    .query(async ({ input }) => {
      return reviewService.getReviewsByPullRequest(input.pullRequestId);
    }),

  // Get a specific review
  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      return reviewService.getReviewById(input.id);
    }),

  // Delete a review
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      
      return reviewService.deleteReview(input.id, userId);
    }),
});
```

### 3.3 Review Service

```typescript
// src/server/services/review-service.ts
import { prisma } from '@/lib/prisma';
import { NotificationService } from './notification-service';

export class ReviewService {
  private notificationService: NotificationService;

  constructor() {
    this.notificationService = new NotificationService();
  }

  /**
   * Submit or update a review
   */
  async submitReview(data: {
    pullRequestId: string;
    reviewerId: string;
    status: 'approved' | 'changes_requested' | 'commented';
    body?: string;
  }) {
    // Verify pull request exists
    const pullRequest = await prisma.pullRequest.findUnique({
      where: { id: data.pullRequestId },
      include: {
        document: true,
        author: true,
      },
    });

    if (!pullRequest) {
      throw new Error('Pull request not found');
    }

    // Check if reviewer already has a review
    const existingReview = await prisma.review.findFirst({
      where: {
        pullRequestId: data.pullRequestId,
        reviewerId: data.reviewerId,
      },
    });

    let review;

    if (existingReview) {
      // Update existing review
      review = await prisma.review.update({
        where: { id: existingReview.id },
        data: {
          status: data.status,
          body: data.body,
          updatedAt: new Date(),
        },
        include: {
          reviewer: true,
        },
      });
    } else {
      // Create new review
      review = await prisma.review.create({
        data: {
          pullRequestId: data.pullRequestId,
          reviewerId: data.reviewerId,
          status: data.status,
          body: data.body,
        },
        include: {
          reviewer: true,
        },
      });
    }

    // Notify the PR author
    await this.notificationService.sendNotification({
      userId: pullRequest.authorId,
      type: 'review_submitted',
      title: `Review ${data.status}: ${pullRequest.title}`,
      message: `${review.reviewer.name} ${this.getReviewStatusMessage(data.status)}`,
      actionUrl: `/pull-requests/${data.pullRequestId}`,
      metadata: {
        pullRequestId: data.pullRequestId,
        reviewId: review.id,
        status: data.status,
      },
    });

    // Check if all reviews are in
    await this.checkAllReviewsSubmitted(data.pullRequestId);

    return review;
  }

  /**
   * Get all reviews for a pull request
   */
  async getReviewsByPullRequest(pullRequestId: string) {
    return prisma.review.findMany({
      where: { pullRequestId },
      include: {
        reviewer: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Get a specific review
   */
  async getReviewById(reviewId: string) {
    return prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        reviewer: true,
        pullRequest: {
          include: {
            document: true,
          },
        },
      },
    });
  }

  /**
   * Delete a review
   */
  async deleteReview(reviewId: string, userId: string) {
    const review = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!review) {
      throw new Error('Review not found');
    }

    if (review.reviewerId !== userId) {
      throw new Error('You can only delete your own reviews');
    }

    return prisma.review.delete({
      where: { id: reviewId },
    });
  }

  /**
   * Check if all requested reviews have been submitted
   */
  private async checkAllReviewsSubmitted(pullRequestId: string) {
    const pullRequest = await prisma.pullRequest.findUnique({
      where: { id: pullRequestId },
      include: {
        reviews: true,
      },
    });

    if (!pullRequest) return;

    // Check if all reviews are submitted (not pending)
    const allSubmitted = pullRequest.reviews.every(
      review => review.status !== 'pending'
    );

    if (allSubmitted) {
      // Notify author that all reviews are in
      await this.notificationService.sendNotification({
        userId: pullRequest.authorId,
        type: 'all_reviews_submitted',
        title: 'All reviews submitted',
        message: `All reviews for "${pullRequest.title}" have been submitted`,
        actionUrl: `/pull-requests/${pullRequestId}`,
        metadata: {
          pullRequestId,
        },
      });
    }
  }

  /**
   * Get a human-readable message for review status
   */
  private getReviewStatusMessage(status: string): string {
    switch (status) {
      case 'approved':
        return 'approved your changes';
      case 'changes_requested':
        return 'requested changes';
      case 'commented':
        return 'left comments';
      default:
        return 'reviewed your changes';
    }
  }
}
```

---

## 4. Pull Request UI Components

### 4.1 Pull Request List Page

```typescript
// src/app/(dashboard)/pull-requests/page.tsx
import React from 'react';
import { PullRequestList } from '@/components/pull-requests/PullRequestList';

export default function PullRequestsPage() {
  return (
    <div className="pull-requests-page">
      <div className="page-header">
        <h1>Pull Requests</h1>
        <button className="btn-primary">New Pull Request</button>
      </div>
      <PullRequestFilters />
      <PullRequestList />
    </div>
  );
}

// src/components/pull-requests/PullRequestList.tsx
import React from 'react';
import { trpc } from '@/lib/trpc';
import { PullRequestCard } from './PullRequestCard';

export const PullRequestList: React.FC = () => {
  const { data: pullRequests, isLoading } = trpc.pullRequests.list.useQuery({
    repositoryId: 'current-repo-id',
    status: 'open',
  });

  if (isLoading) return <div>Loading...</div>;

  return (
    <div className="pull-request-list">
      {pullRequests?.map((pr) => (
        <PullRequestCard key={pr.id} pullRequest={pr} />
      ))}
    </div>
  );
};

// src/components/pull-requests/PullRequestCard.tsx
import React from 'react';
import { PullRequest } from '@/types';

interface PullRequestCardProps {
  pullRequest: PullRequest;
}

export const PullRequestCard: React.FC<PullRequestCardProps> = ({ pullRequest }) => {
  const approvedCount = pullRequest.reviews.filter(r => r.status === 'approved').length;
  const changesRequestedCount = pullRequest.reviews.filter(r => r.status === 'changes_requested').length;
  const pendingCount = pullRequest.reviews.filter(r => r.status === 'pending').length;

  return (
    <div className="pull-request-card">
      <div className="pr-icon">
        <svg viewBox="0 0 16 16" fill="currentColor">
          <path d="M7.177 3.073L9.573.677A.25.25 0 0110 .854v4.792a.25.25 0 01-.427.177L7.177 3.427a.25.25 0 010-.354zM3.75 2.5a.75.75 0 100 1.5.75.75 0 000-1.5zm-2.25.75a2.25 2.25 0 113 2.122V6A2.5 2.5 0 017 8.5H5.878a2.25 2.25 0 01-3.378-2.122zM6 8.5a1 1 0 100-2 1 1 0 000 2z"/>
        </svg>
      </div>
      
      <div className="pr-content">
        <div className="pr-header">
          <h3 className="pr-title">
            <a href={`/pull-requests/${pullRequest.id}`}>
              {pullRequest.title}
            </a>
          </h3>
          <span className={`pr-status status-${pullRequest.status}`}>
            {pullRequest.status}
          </span>
        </div>
        
        <div className="pr-meta">
          <span className="pr-number">#{pullRequest.id.slice(0, 8)}</span>
          <span className="pr-branches">
            {pullRequest.sourceBranch.name} → {pullRequest.targetBranch.name}
          </span>
          <span className="pr-author">
            by {pullRequest.author.name}
          </span>
          <span className="pr-time">
            {formatRelativeTime(pullRequest.createdAt)}
          </span>
        </div>
        
        <div className="pr-reviews">
          {approvedCount > 0 && (
            <span className="review-badge approved">
              ✓ {approvedCount} approved
            </span>
          )}
          {changesRequestedCount > 0 && (
            <span className="review-badge changes-requested">
              ✗ {changesRequestedCount} changes requested
            </span>
          )}
          {pendingCount > 0 && (
            <span className="review-badge pending">
              ○ {pendingCount} pending
            </span>
          )}
        </div>
        
        {pullRequest.conflicted && (
          <div className="pr-conflict-warning">
            ⚠️ This pull request has conflicts that must be resolved
          </div>
        )}
      </div>
    </div>
  );
};
```

### 4.2 Pull Request Detail Page

```typescript
// src/app/(dashboard)/pull-requests/[id]/page.tsx
import React from 'react';
import { trpc } from '@/lib/trpc';
import { PullRequestDetail } from '@/components/pull-requests/PullRequestDetail';

export default function PullRequestDetailPage({ params }: { params: { id: string } }) {
  const { data: pullRequest, isLoading } = trpc.pullRequests.getById.useQuery({
    id: params.id,
  });

  if (isLoading) return <div>Loading...</div>;
  if (!pullRequest) return <div>Pull request not found</div>;

  return <PullRequestDetail pullRequest={pullRequest} />;
}

// src/components/pull-requests/PullRequestDetail.tsx
import React, { useState } from 'react';
import { PullRequest } from '@/types';
import { PullRequestHeader } from './PullRequestHeader';
import { PullRequestTabs } from './PullRequestTabs';
import { ConversationTab } from './ConversationTab';
import { CommitsTab } from './CommitsTab';
import { FilesChangedTab } from './FilesChangedTab';

export const PullRequestDetail: React.FC<{ pullRequest: PullRequest }> = ({ pullRequest }) => {
  const [activeTab, setActiveTab] = useState<'conversation' | 'commits' | 'files'>('conversation');

  return (
    <div className="pull-request-detail">
      <PullRequestHeader pullRequest={pullRequest} />
      
      <div className="pr-content">
        <div className="pr-main">
          <PullRequestTabs
            activeTab={activeTab}
            onTabChange={setActiveTab}
            commentCount={pullRequest.comments.length}
          />
          
          {activeTab === 'conversation' && (
            <ConversationTab pullRequest={pullRequest} />
          )}
          {activeTab === 'commits' && (
            <CommitsTab pullRequest={pullRequest} />
          )}
          {activeTab === 'files' && (
            <FilesChangedTab pullRequest={pullRequest} />
          )}
        </div>
        
        <div className="pr-sidebar">
          <ReviewersPanel pullRequest={pullRequest} />
          <MergePanel pullRequest={pullRequest} />
        </div>
      </div>
    </div>
  );
};

// src/components/pull-requests/PullRequestHeader.tsx
import React from 'react';
import { PullRequest } from '@/types';

interface PullRequestHeaderProps {
  pullRequest: PullRequest;
}

export const PullRequestHeader: React.FC<PullRequestHeaderProps> = ({ pullRequest }) => {
  const canMerge = pullRequest.status === 'open' && 
                   !pullRequest.conflicted &&
                   pullRequest.reviews.every(r => r.status === 'approved');

  return (
    <div className="pr-header">
      <div className="pr-title-section">
        <h1>
          <span className="pr-number">#{pullRequest.id.slice(0, 8)}</span>
          {pullRequest.title}
        </h1>
        <span className={`pr-status status-${pullRequest.status}`}>
          {pullRequest.status}
        </span>
      </div>
      
      <div className="pr-actions">
        {pullRequest.status === 'open' && (
          <>
            <button className="btn-secondary">Close Pull Request</button>
            {canMerge && (
              <button className="btn-primary">Merge Pull Request</button>
            )}
          </>
        )}
        {pullRequest.status === 'closed' && (
          <button className="btn-secondary">Reopen</button>
        )}
        {pullRequest.conflicted && (
          <button className="btn-warning" disabled>
            Resolve Conflicts
          </button>
        )}
      </div>
      
      <div className="pr-meta">
        <div className="pr-branches">
          <span className="branch-label">Source:</span>
          <span className="branch-name">{pullRequest.sourceBranch.name}</span>
          <span className="arrow">→</span>
          <span className="branch-label">Target:</span>
          <span className="branch-name">{pullRequest.targetBranch.name}</span>
        </div>
        
        <div className="pr-author">
          <img src={pullRequest.author.image} alt={pullRequest.author.name} />
          <span>{pullRequest.author.name}</span>
          <span>wants to merge</span>
          <span>{pullRequest.reviews.length} commits</span>
          <span>into</span>
          <span className="branch-name">{pullRequest.targetBranch.name}</span>
          <span>from</span>
          <span className="branch-name">{pullRequest.sourceBranch.name}</span>
        </div>
      </div>
      
      {pullRequest.description && (
        <div className="pr-description">
          <h3>Description</h3>
          <p>{pullRequest.description}</p>
        </div>
      )}
    </div>
  );
};

// src/components/pull-requests/ReviewersPanel.tsx
import React from 'react';
import { PullRequest } from '@/types';

interface ReviewersPanelProps {
  pullRequest: PullRequest;
}

export const ReviewersPanel: React.FC<ReviewersPanelProps> = ({ pullRequest }) => {
  return (
    <div className="reviewers-panel">
      <h3>Reviewers</h3>
      <div className="reviewers-list">
        {pullRequest.reviews.map((review) => (
          <div key={review.id} className="reviewer-item">
            <img src={review.reviewer.image} alt={review.reviewer.name} />
            <div className="reviewer-info">
              <span className="reviewer-name">{review.reviewer.name}</span>
              <span className={`review-status status-${review.status}`}>
                {review.status}
              </span>
            </div>
          </div>
        ))}
      </div>
      <button className="btn-secondary btn-sm">Add Reviewers</button>
    </div>
  );
};

// src/components/pull-requests/MergePanel.tsx
import React from 'react';
import { PullRequest } from '@/types';

interface MergePanelProps {
  pullRequest: PullRequest;
}

export const MergePanel: React.FC<MergePanelProps> = ({ pullRequest }) => {
  const canMerge = pullRequest.status === 'open' && 
                   !pullRequest.conflicted &&
                   pullRequest.reviews.every(r => r.status === 'approved');

  return (
    <div className="merge-panel">
      <h3>Merge Pull Request</h3>
      
      {pullRequest.conflicted && (
        <div className="merge-conflict">
          <div className="conflict-icon">⚠️</div>
          <p>This pull request has conflicts that must be resolved before merging.</p>
          <button className="btn-warning" disabled>
            Resolve Conflicts
          </button>
        </div>
      )}
      
      {!pullRequest.conflicted && pullRequest.reviews.length > 0 && !canMerge && (
        <div className="merge-blocked">
          <div className="blocked-icon">🔒</div>
          <p>Waiting for all reviewers to approve.</p>
        </div>
      )}
      
      {canMerge && (
        <div className="merge-ready">
          <div className="ready-icon">✓</div>
          <p>This pull request can be merged.</p>
          
          <div className="merge-options">
            <label>
              <input type="checkbox" />
              Delete source branch after merge
            </label>
          </div>
          
          <button className="btn-primary btn-block">
            Merge Pull Request
          </button>
          
          <select className="merge-method-select">
            <option value="merge">Create a merge commit</option>
            <option value="squash">Squash and merge</option>
            <option value="rebase">Rebase and merge</option>
          </select>
        </div>
      )}
      
      {pullRequest.reviews.length === 0 && (
        <div className="merge-no-reviews">
          <p>No reviewers assigned. Add reviewers to enable merge checks.</p>
          <button className="btn-secondary btn-sm">Add Reviewers</button>
        </div>
      )}
    </div>
  );
};
```

### 4.3 Review Submission Component

```typescript
// src/components/pull-requests/ReviewSubmission.tsx
import React, { useState } from 'react';
import { trpc } from '@/lib/trpc';

interface ReviewSubmissionProps {
  pullRequestId: string;
  onReviewSubmitted: () => void;
}

export const ReviewSubmission: React.FC<ReviewSubmissionProps> = ({
  pullRequestId,
  onReviewSubmitted,
}) => {
  const [status, setStatus] = useState<'approved' | 'changes_requested' | 'commented'>('commented');
  const [body, setBody] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitReview = trpc.reviews.submit.useMutation({
    onSuccess: () => {
      setIsSubmitting(false);
      onReviewSubmitted();
    },
    onError: () => {
      setIsSubmitting(false);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    submitReview.mutate({
      pullRequestId,
      status,
      body,
    });
  };

  return (
    <div className="review-submission">
      <h3>Submit Review</h3>
      
      <form onSubmit={handleSubmit}>
        <div className="review-status-options">
          <label className="status-option">
            <input
              type="radio"
              name="status"
              value="approved"
              checked={status === 'approved'}
              onChange={(e) => setStatus(e.target.value as any)}
            />
            <span className="status-icon approved">✓</span>
            <span className="status-label">Approve</span>
          </label>
          
          <label className="status-option">
            <input
              type="radio"
              name="status"
              value="changes_requested"
              checked={status === 'changes_requested'}
              onChange={(e) => setStatus(e.target.value as any)}
            />
            <span className="status-icon changes-requested">✗</span>
            <span className="status-label">Request Changes</span>
          </label>
          
          <label className="status-option">
            <input
              type="radio"
              name="status"
              value="commented"
              checked={status === 'commented'}
              onChange={(e) => setStatus(e.target.value as any)}
            />
            <span className="status-icon commented">💬</span>
            <span className="status-label">Comment</span>
          </label>
        </div>
        
        <textarea
          className="review-body"
          placeholder="Leave a comment (optional)"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
        />
        
        <div className="review-actions">
          <button
            type="submit"
            className={`btn-${status === 'approved' ? 'primary' : status === 'changes_requested' ? 'danger' : 'secondary'}`}
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Submitting...' : 'Submit Review'}
          </button>
        </div>
      </form>
    </div>
  );
};
```

---

## 5. Merge Strategies

### 5.1 Merge Commit

Creates a new commit that has two parents (the source and target branch tips).

```typescript
async mergeWithMergeCommit(
  sourceVersion: DocumentVersion,
  targetVersion: DocumentVersion,
  options: MergeOptions
): Promise<DocumentVersion> {
  // Create a new version with both parents
  return prisma.documentVersion.create({
    data: {
      documentId: sourceVersion.documentId,
      branchId: options.targetBranchId,
      version: await this.getNextVersionNumber(sourceVersion.documentId, options.targetBranchId),
      filePath: sourceVersion.filePath,
      commitHash: this.generateCommitHash(),
      commitMessage: `Merge ${options.sourceBranchName} into ${options.targetBranchName}`,
      authorId: options.userId,
      parentVersionId: targetVersion.id,
      // Store merge parent info
      metadata: {
        mergeType: 'merge_commit',
        mergeSourceId: sourceVersion.id,
      },
    },
  });
}
```

### 5.2 Squash and Merge

Combines all commits from the source branch into a single commit on the target branch.

```typescript
async mergeWithSquash(
  sourceVersions: DocumentVersion[],
  targetVersion: DocumentVersion,
  options: MergeOptions
): Promise<DocumentVersion> {
  // Use the latest source version
  const latestSource = sourceVersions[sourceVersions.length - 1];
  
  return prisma.documentVersion.create({
    data: {
      documentId: latestSource.documentId,
      branchId: options.targetBranchId,
      version: await this.getNextVersionNumber(latestSource.documentId, options.targetBranchId),
      filePath: latestSource.filePath,
      commitHash: this.generateCommitHash(),
      commitMessage: options.commitMessage || `Squashed ${sourceVersions.length} commits`,
      authorId: options.userId,
      parentVersionId: targetVersion.id,
      metadata: {
        mergeType: 'squash',
        squashedCommitCount: sourceVersions.length,
      },
    },
  });
}
```

### 5.3 Rebase and Merge

Replays source branch commits onto the target branch.

```typescript
async mergeWithRebase(
  sourceVersions: DocumentVersion[],
  targetVersion: DocumentVersion,
  options: MergeOptions
): Promise<DocumentVersion[]> {
  const rebasedVersions: DocumentVersion[] = [];
  
  // Replay each commit from source onto target
  for (const sourceVersion of sourceVersions) {
    const rebasedVersion = await prisma.documentVersion.create({
      data: {
        documentId: sourceVersion.documentId,
        branchId: options.targetBranchId,
        version: await this.getNextVersionNumber(sourceVersion.documentId, options.targetBranchId),
        filePath: sourceVersion.filePath,
        commitHash: this.generateCommitHash(),
        commitMessage: sourceVersion.commitMessage,
        authorId: sourceVersion.authorId,
        parentVersionId: rebasedVersions.length > 0 
          ? rebasedVersions[rebasedVersions.length - 1].id 
          : targetVersion.id,
        metadata: {
          mergeType: 'rebase',
          originalCommitId: sourceVersion.id,
        },
      },
    });
    
    rebasedVersions.push(rebasedVersion);
  }
  
  return rebasedVersions;
}
```

---

## 6. Conflict Resolution

### 6.1 Conflict Detection

```typescript
interface Conflict {
  type: 'paragraph_conflict' | 'formatting_conflict' | 'table_conflict';
  index: number;
  message: string;
  sourceContent?: any;
  targetContent?: any;
}

async detectConflicts(
  sourceVersion: DocumentVersion,
  targetVersion: DocumentVersion
): Promise<Conflict[]> {
  const conflicts: Conflict[] = [];
  
  // Parse both documents
  const [sourceDoc, targetDoc] = await Promise.all([
    this.parseDocumentVersion(sourceVersion),
    this.parseDocumentVersion(targetVersion),
  ]);
  
  // Generate diff
  const changes = this.diffGenerator.generateDiff(targetDoc, sourceDoc);
  
  // Check for conflicts
  for (const change of changes) {
    if (change.changeType === 'modified') {
      // Check if the same element was modified in both branches
      // This is a simplified check - in reality, you'd need to track
      // which branch made which changes
      conflicts.push({
        type: 'paragraph_conflict',
        index: change.index,
        message: 'Paragraph modified in both branches',
        sourceContent: change.newContent,
        targetContent: change.oldContent,
      });
    }
  }
  
  return conflicts;
}
```

### 6.2 Conflict Resolution UI

```typescript
// src/components/pull-requests/ConflictResolution.tsx
import React, { useState } from 'react';
import { Conflict } from '@/types';

interface ConflictResolutionProps {
  conflicts: Conflict[];
  onResolve: (resolutions: Map<number, 'source' | 'target' | 'manual'>) => void;
}

export const ConflictResolution: React.FC<ConflictResolutionProps> = ({
  conflicts,
  onResolve,
}) => {
  const [resolutions, setResolutions] = useState<Map<number, 'source' | 'target' | 'manual'>>(new Map());
  
  const handleResolution = (conflictIndex: number, resolution: 'source' | 'target' | 'manual') => {
    const newResolutions = new Map(resolutions);
    newResolutions.set(conflictIndex, resolution);
    setResolutions(newResolutions);
  };
  
  const allResolved = conflicts.every((_, index) => resolutions.has(index));
  
  return (
    <div className="conflict-resolution">
      <h2>Resolve Merge Conflicts</h2>
      <p>There are {conflicts.length} conflicts that need to be resolved.</p>
      
      {conflicts.map((conflict, index) => (
        <ConflictItem
          key={index}
          conflict={conflict}
          index={index}
          resolution={resolutions.get(index)}
          onResolutionChange={handleResolution}
        />
      ))}
      
      <div className="conflict-actions">
        <button
          className="btn-primary"
          disabled={!allResolved}
          onClick={() => onResolve(resolutions)}
        >
          Resolve Conflicts
        </button>
        <button className="btn-secondary">
          Cancel
        </button>
      </div>
    </div>
  );
};

const ConflictItem: React.FC<{
  conflict: Conflict;
  index: number;
  resolution?: 'source' | 'target' | 'manual';
  onResolutionChange: (index: number, resolution: 'source' | 'target' | 'manual') => void;
}> = ({ conflict, index, resolution, onResolutionChange }) => {
  return (
    <div className="conflict-item">
      <div className="conflict-header">
        <span className="conflict-number">Conflict {index + 1}</span>
        <span className="conflict-type">{conflict.type}</span>
      </div>
      
      <p className="conflict-message">{conflict.message}</p>
      
      <div className="conflict-options">
        <div className="conflict-side source">
          <h4>Source Branch</h4>
          <div className="conflict-content">
            {renderContent(conflict.sourceContent)}
          </div>
          <button
            className={`btn-secondary ${resolution === 'source' ? 'active' : ''}`}
            onClick={() => onResolutionChange(index, 'source')}
          >
            Accept Source
          </button>
        </div>
        
        <div className="conflict-divider">vs</div>
        
        <div className="conflict-side target">
          <h4>Target Branch</h4>
          <div className="conflict-content">
            {renderContent(conflict.targetContent)}
          </div>
          <button
            className={`btn-secondary ${resolution === 'target' ? 'active' : ''}`}
            onClick={() => onResolutionChange(index, 'target')}
          >
            Accept Target
          </button>
        </div>
      </div>
      
      <div className="conflict-manual">
        <button
          className={`btn-secondary ${resolution === 'manual' ? 'active' : ''}`}
          onClick={() => onResolutionChange(index, 'manual')}
        >
          Edit Manually
        </button>
      </div>
    </div>
  );
};
```

---

## 7. Notifications

### 7.1 Notification Types

```typescript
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
```

### 7.2 Notification Service

```typescript
// src/server/services/notification-service.ts
import { prisma } from '@/lib/prisma';

export class NotificationService {
  /**
   * Send a notification to a user
   */
  async sendNotification(data: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    actionUrl?: string;
    metadata?: Record<string, any>;
  }) {
    return prisma.notification.create({
      data: {
        userId: data.userId,
        type: data.type,
        title: data.title,
        message: data.message,
        actionUrl: data.actionUrl,
        metadata: data.metadata,
      },
    });
  }

  /**
   * Get unread notifications for a user
   */
  async getUnreadNotifications(userId: string) {
    return prisma.notification.findMany({
      where: {
        userId,
        read: false,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string, userId: string) {
    return prisma.notification.updateMany({
      where: {
        id: notificationId,
        userId,
      },
      data: { read: true },
    });
  }

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(userId: string) {
    return prisma.notification.updateMany({
      where: {
        userId,
        read: false,
      },
      data: { read: true },
    });
  }
}
```

---

## 8. Summary

This technical specification provides a comprehensive approach to implementing a GitHub-like pull request workflow and review process for DOCX documents:

### Key Features:
1. **Pull Request Lifecycle**: Draft → Open → Merged/Closed with proper state management
2. **Review Process**: Request reviews, submit reviews (approve/request changes/comment), track review status
3. **Merge Strategies**: Merge commit, squash and merge, rebase and merge
4. **Conflict Detection**: Automatic detection of merge conflicts
5. **Conflict Resolution**: UI for resolving conflicts by choosing source, target, or manual editing
6. **Notifications**: Real-time notifications for review requests, submissions, and PR status changes
7. **Permission System**: Role-based access control for creating, reviewing, and merging PRs

### Technical Highlights:
- Type-safe API with tRPC and Zod validation
- Comprehensive service layer for business logic
- React components for all UI interactions
- Database models with proper relationships
- Notification system for keeping users informed

The system is designed to provide a familiar, developer-centric experience for document collaboration while handling the unique challenges of working with DOCX files.
