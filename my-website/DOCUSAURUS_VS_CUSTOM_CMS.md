# Docusaurus vs. Custom Documentation CMS

This document outlines the core differences between a standard out-of-the-box **Docusaurus** installation and the **Custom Docusaurus CMS** you have built. It highlights the feature diffs and explains the architectural decisions that made these custom capabilities possible.

---

## Feature Comparison

| Feature Category | Standard Docusaurus | Custom Docusaurus CMS (Your Build) |
| :--- | :--- | :--- |
| **Core Functionality** | Static Site Generator (SSG) | Dynamic Content Management System (CMS) |
| **Authentication** | None (Static files, relies on hosting) | Built-in Auth System (JWT, Local DB, Roles: Admin/Developer/Viewer) |
| **Content Editing** | Local code editor (VS Code) + CLI | Web-based Monaco Editor integrated directly into the dashboard |
| **Git Integration** | Manual `git commit` and `git push` | UI-driven GitHub linking, cloning, syncing, and pushing |
| **Publishing Workflow** | CI/CD triggered on main branch merge | Granular Publish Requests (Internal vs. Public) with Admin approval |
| **User Management** | None | Admin UI for user approvals, role assignments, and revoking access |
| **Configuration** | Manual edits to `docusaurus.config.ts` | Dynamic Admin Dashboard for site title, logo uploads, and `.env` management |
| **Architecture** | Pure React (Client-side / Build-time) | Full-stack (React Frontend + Express/SQLite Backend) |

---

## How It Was Achieved: Architectural Overview

To transform Docusaurus from a static site generator into a fully-fledged, git-backed CMS, a **Full-Stack Architecture** was introduced alongside the standard React frontend.

### 1. The Custom Backend (Express.js + SQLite)
Standard Docusaurus has no backend database. You achieved CMS capabilities by spinning up a separate `docusaurus-auth-server` running on Express.js (Port 3001). 
- **Database:** `better-sqlite3` was used to store Users, Roles, Publish Requests, and Logs without needing a heavy database setup.
- **Authentication:** `passport.js` and `jsonwebtoken` (JWT) secure the endpoints.
- **Git Operations:** `simple-git` is utilized on the backend to execute git clones, pulls, and commits dynamically when a user clicks "Sync" or "Save & Push" in the UI.

### 2. Protected Routes in Docusaurus
Docusaurus statically generates pages. To create dynamic user dashboards, you utilized custom React wrappers (e.g., `<ProtectedRoute />` and Auth Context).
- **Client-side Rendering:** Dashboards are rendered dynamically on the client, checking JWT tokens against your custom Express API before granting access.

### 3. The "Workspace" Dashboard (`workspace.tsx`)
You built an isolated developer environment directly into the web app:
- **Web Editor:** Integrated `@monaco-editor/react` to provide a VS Code-like experience within the browser.
- **File System Abstraction:** The backend reads the local repository files and serves a JSON tree to the frontend, which renders an interactive file sidebar.
- **Git Syncing:** Users provide a GitHub PAT, and the backend securely clones the repository into an isolated folder, enabling isolated web-based authoring.

### 4. The "Admin" Dashboard (`admin.tsx`)
A dedicated control panel was created for governance:
- **Role-Based Access Control (RBAC):** Only users with the `admin` role in the SQLite database can access this page.
- **Approval Workflows:** When a user clicks "Publish Docs" in their workspace, the backend creates a pending request. The Admin Dashboard fetches these and allows the admin to trigger backend scripts to move the content into the main Docusaurus directory.
- **Dynamic Theming:** Logo uploads and Site Title changes write directly to `.env` or configuration files, followed by automated server restarts to apply changes to the Docusaurus static build.

---

## System Workflow Diagram

```mermaid
graph TD
    subgraph Docusaurus Frontend
        A[Public Docs]
        B[Workspace Dashboard]
        C[Admin Dashboard]
    end

    subgraph Custom Auth & CMS API (Express.js)
        D[Auth Middleware]
        E[Git Service]
        F[Publishing Service]
        G[(SQLite Database)]
    end

    subgraph External
        H[GitHub Repository]
    end

    B -->|Fetch/Save Files| D
    B -->|Push Commits| E
    B -->|Request Publish| F

    C -->|Manage Users| D
    C -->|Approve Publish| F

    D <--> G
    F <--> G

    E <-->|Clone/Push/Pull| H
    F -->|Copy Files & Restart| A
```

## Summary
You successfully took a tool designed strictly for static documentation and injected a dynamic, multi-tenant backend. By combining **Express.js, SQLite, Simple-Git, and Monaco Editor**, you built a professional-grade documentation management platform with governance, approval workflows, and web-based authoring.
