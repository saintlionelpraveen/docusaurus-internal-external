---
sidebar_position: 5
---

# Development Setup

Internal guide for setting up the development environment.

## Prerequisites

- Node.js >= 20.0
- npm or pnpm
- Git

## Local Development

### 1. Clone the Repository

```bash
git clone <repository-url>
cd my-website
```

### 2. Install Dependencies

```bash
npm install
cd server && npm install && cd ..
```

### 3. Seed the Database

```bash
cd server && npm run seed && cd ..
```

### 4. Start Development

```bash
npm run dev
```

This starts both the Docusaurus dev server (port 3000) and the auth server (port 3001).

## Default Credentials

| Username | Password | Role |
|----------|----------|------|
| admin | Admin@123456 | Administrator |

:::danger
Change the default credentials immediately after first login!
:::

## Architecture Overview

```
┌─────────────────────────────┐
│   Docusaurus (Port 3000)    │
│   Static Site Generator     │
│   Public + Internal Docs    │
├─────────────────────────────┤
│   React Auth Layer          │
│   AuthContext + Protected   │
│   Route Components          │
└──────────┬──────────────────┘
           │ API Calls
┌──────────▼──────────────────┐
│   Express Server (3001)     │
│   JWT + OAuth + SQLite      │
└─────────────────────────────┘
```
