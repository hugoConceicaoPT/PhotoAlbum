# ADR-035: Figma design direction decisions of 2026-11-15

| Field | Value |
|---|---|
| Status | Proposed |
| Decided by | The project owner, as evidenced below; this ADR was written during the 2026-12-10 documentation migration |
| Date | See the evidence line |
| Evidence | `docs/design/figma-reference.md`, section "Owner decisions (2026-11-15)" (line 151); later rounds in sections at lines 384 and 436 (not transcribed here). |
| Source | [figma-reference.md](../design/figma-reference.md), section "Owner decisions (2026-11-15)" |

> **Proposed.** The wording below is a transcription for the owner to confirm; it is not yet recorded as an approved decision.

## Context

The Frontend Engineer recorded the owner's design-direction decisions in the Figma reference document. They are not part of `docs/decisions.md`.

## Decision

As recorded in the Figma reference: (1) implementation starts with Home and Álbuns and reviews the existing implementation against the screenshots first; (2) the desktop "– proposed" frames are approved as the design direction; (3) Login, Registar and password recovery are in scope, using the Figma designs, with a flagged proposal for password recovery because no design exists; (4) no tablet-specific layouts, but intermediate widths must stay usable; (5) the Frontend Engineer designs loading, empty and error states in the existing design language; (6) theme tokens may be introduced, keeping Bootstrap if it stays suitable.

## Alternatives

Not recorded.

## Consequences

Status is Proposed until the owner confirms that this transcription matches their decisions. The amber and font values were later superseded by values read from Figma (`figma-reference.md`, section "Font and amber verified from Figma"). No recommendation is converted into a decision here.

## Related

- Concept: [Frontend architecture and design](../concepts/frontend-architecture-and-design.md)
- Related: [ADR-020](ADR-020-password-recovery-proposal.md), [ADR-022](ADR-022-signed-in-header-and-mobile-account-menu.md)
