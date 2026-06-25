---
sidebar_position: 1
---

# Getting Started — Internal Docs

Welcome to the **Internal Documentation Portal**. This section contains guides, API references, and development resources for the engineering team.

:::caution Internal Only
This documentation is protected and requires authentication. Do not share credentials with unauthorized users.
:::

## What's Available

| Category | Description |
|----------|-------------|
| API Specs | REST and GraphQL API endpoint documentation |
| Architecture | System design documents and diagrams |
| Runbooks | Operational procedures and troubleshooting guides |
| Development | Local setup, coding standards, and workflows |

## Quick Links

- **API Documentation**: Internal API endpoints and authentication flows
- **System Architecture**: High-level system design and data flow diagrams
- **Deployment Guide**: CI/CD pipelines and deployment procedures
- **Coding Standards**: Code style, review process, and best practices

## Adding New Documentation

To add new internal documentation:

1. Create a new folder under `internal-docs/`:
   ```bash
   mkdir -p internal-docs/my-new-category
   ```

2. Add an `intro.md` file:
   ```bash
   echo "# My New Category" > internal-docs/my-new-category/intro.md
   ```

3. The documentation will be automatically detected and added to the internal portal.

## Versioning Internal Docs

Internal docs support the same versioning system as public product docs:

```bash
npm run version-doc internal-getting-started 1.0.0
```

This creates a versioned snapshot of the documentation.
