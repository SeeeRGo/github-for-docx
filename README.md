# GitHub-like DOCX Collaboration Platform

A modern, developer-centric document collaboration platform that brings Git-style version control, pull requests, and code review workflows to Microsoft Word (.docx) documents.

## Project Status

This is a work-in-progress implementation. Many features are still being developed.

### Completed ✅

- ✅ Project structure and folder organization
- ✅ Prisma schema for all models
- ✅ Type definitions
- ✅ Utility functions
- ✅ Basic UI components (Button, Card)
- ✅ tRPC router structure (placeholder)
- ✅ Main landing page
- ✅ Global CSS styling

### In Progress ⚠️

- ⚠️ tRPC configuration (needs package installation)
- ⚠️ Prisma setup (needs package installation)
- ⚠️ NextAuth setup (needs package installation)

### Pending 📋

- 📋 Run database migrations
- 📋 Set up file storage abstraction layer
- 📋 Create document parser service
- 📋 Create diff generator service
- 📋 Build authentication pages (login/signup)
- 📋 Build repository management UI
- 📋 Build document upload and management
- 📋 Build version control system (branches, commits)
- 📋 Build pull request system
- 📋 Build comment system
- 📋 Build diff visualization components
- 📋 Add testing infrastructure

## Technology Stack

- **Framework**: Next.js 14+ (App Router)
- **UI Library**: React 18+
- **Styling**: Tailwind CSS
- **State Management**: React Query (TanStack Query)
- **Type Safety**: TypeScript throughout
- **API Layer**: tRPC (end-to-end type safety)
- **Runtime**: Node.js with Next.js API routes
- **ORM**: Prisma
- **Database**: SQLite (with option to migrate to PostgreSQL)
- **Authentication**: NextAuth.js v5 (Auth.js)
- **Document Processing**: docx library (planned)
- **Diff Generation**: diff-match-patch (planned)

## Getting Started

### Prerequisites

Before running the project, you need to install the required dependencies:

```bash
pnpm install
```

### Environment Setup

1. Copy `.env.example` to `.env` and configure your environment variables:
   - `DATABASE_URL`: Path to your SQLite database
   - `NEXTAUTH_SECRET`: Secret key for NextAuth
   - `NEXTAUTH_URL`: Your application URL
   - OAuth provider credentials (Google, GitHub) - optional

### Database Setup

```bash
# Generate Prisma client
pnpm prisma generate

# Run migrations
pnpm prisma migrate dev

# (Optional) Seed database
pnpm prisma db seed
```

### Development

```bash
# Start development server
pnpm dev
```

The application will be available at `http://localhost:3000`

## Project Structure

```
github-for-docx/
├── prisma/
│   ├── schema.prisma          # Database schema
│   └── migrations/             # Database migrations
├── src/
│   ├── app/                    # Next.js App Router pages
│   │   ├── (auth)/           # Authentication pages
│   │   ├── (dashboard)/       # Dashboard pages
│   │   ├── api/               # API routes
│   │   │   └── trpc/        # tRPC API handler
│   │   ├── globals.css         # Global styles
│   │   ├── layout.tsx         # Root layout
│   │   └── page.tsx           # Home page
│   ├── components/
│   │   ├── ui/                # Reusable UI components
│   │   ├── auth/              # Authentication components
│   │   ├── documents/          # Document components
│   │   ├── pull-requests/     # PR components
│   │   ├── comments/           # Comment components
│   │   └── diff/              # Diff visualization
│   ├── lib/
│   │   ├── auth.ts            # Auth configuration
│   │   ├── prisma.ts          # Prisma client
│   │   ├── trpc.ts            # tRPC client
│   │   └── utils.ts           # Utility functions
│   ├── server/
│   │   ├── api/
│   │   │   ├── routers/        # tRPC routers
│   │   │   ├── context.ts       # tRPC context
│   │   │   ├── root.ts          # tRPC root
│   │   │   └── trpc.ts          # tRPC handler
│   │   └── services/          # Business logic services
│   └── types/
│       └── index.ts            # TypeScript types
├── public/                      # Static assets
├── .env                         # Environment variables
├── .env.example                 # Environment variables template
├── package.json
├── tsconfig.json
├── next.config.ts
├── tailwind.config.ts
├── postcss.config.mjs
└── eslint.config.mjs
```

## Core Features

### 1. Authentication & User Management
- OAuth login with Google and GitHub
- User profile management
- Session persistence
- Email verification (optional)

### 2. Repository & Document Management
- Create repositories (collections of documents)
- Upload and manage DOCX documents
- Document metadata (title, description, tags)
- Repository permissions (owner, admin, write, read)
- Collaborator management

### 3. Version Control System
- **Branching**: Create, switch, and delete branches
- **Commits**: Save document changes with commit messages
- **Version History**: View all versions of a document
- **Diff Visualization**: Side-by-side comparison of document versions
- **Rollback**: Revert to previous versions

### 4. Pull Request Workflow
- Create pull requests between branches
- Request reviews from collaborators
- Inline commenting on specific document sections
- Review status tracking (approved, changes requested, commented)
- Merge with conflict detection
- PR status lifecycle (open, merged, closed, draft)

### 5. Comment System
- **General Comments**: Discussion threads on pull requests
- **Inline Comments**: Comments on specific paragraphs/sections
- **Threaded Replies**: Nested comment discussions
- **Resolution**: Mark comments as resolved
- **Mentions**: @mention collaborators
- **Notifications**: Email/in-app notifications for mentions

### 6. Document Reviewing Experience
- **Diff Views**: Side-by-side and unified diff modes
- **Change Highlighting**: Visual indicators for additions, deletions, modifications
- **Navigation**: Jump between changes
- **Inline Commenting**: Click to comment on specific sections
- **Review Mode**: Approve, request changes, or comment
- **Export**: Download reviewed document with comments

## Next Steps

To continue development, the following packages need to be installed:

```bash
pnpm add @prisma/client next-auth@beta @auth/prisma-adapter docx jszip diff-match-patch @tanstack/react-virtual lucide-react class-variance-authority clsx tailwind-merge
```

Then run:

```bash
# Generate Prisma client
pnpm prisma generate

# Run migrations
pnpm prisma migrate dev
```

## Contributing

This project is in early development. Contributions are welcome!

## License

MIT
