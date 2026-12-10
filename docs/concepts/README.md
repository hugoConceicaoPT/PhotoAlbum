# Concepts

A concept document explains how a part of the system works. Each has **Current** (confirmed by a cited document), **Intended** (approved direction, not yet implemented) and **Planned or unresolved** sections, so a proposal is never presented as implemented. API contracts stay in [`docs/api/`](../api/auth-contract.md) and are linked, not copied. Reasons for choices are in the [ADRs](../adr/README.md).

- [Authentication and authorization](authentication-and-authorization.md)
- [Albums and collections domain model](albums-and-collections.md)
- [Photo upload and processing](photo-upload-and-processing.md)
- [Private photo delivery](private-photo-delivery.md)
- [Storage and OCI integration](storage-and-oci-integration.md)
- [API conventions](api-conventions.md)
- [Rate limiting and upload security](rate-limiting-and-upload-security.md)
- [Frontend architecture and design](frontend-architecture-and-design.md)
- [Agent safeguards and workflow](agent-safeguards-and-workflow.md)
- [Database migrations (moved from `docs/database-migrations.md`)](database-migrations.md)

Relocated rather than rewritten: the consent API stays in [`docs/api/consent.md`](../api/consent.md).
