---
name: figma-implementation
description: Implements the existing Figma designs in the React and TypeScript application while preserving visual consistency and responsive behavior.
---

# Figma Implementation

## Purpose

Translate supplied Figma designs into accurate, reusable React components.

## Design source

The existing Figma design is the primary visual reference.

The only Figma file agents must use as the design source is **PhotoMemory – Redesign**. Do not use any other Figma file, draft or page as a visual reference. Figwright MCP is the official and exclusive Figma integration (the old Figma MCP is retired and must not be used). If the file or a needed frame cannot be found or accessed through Figwright, or Figwright is unavailable or fails, report it and stop Figma-dependent work. Do not guess and do not invent design specifications.

Figma file URL: https://www.figma.com/design/CTIhmSkm8zDbhpWQuGIeiB/PhotoMemory-%E2%80%93-Redesign (fileKey: `CTIhmSkm8zDbhpWQuGIeiB`). The only approved Figma MCP is Figwright, which identifies the file by name: start with `ping` and `list_files`, claim the file with `use_file`, then read with `get_design_context` and verify with `get_screenshot` (use the `figma-codegen` skill for design to code). Writing into the file (the `figma-build` skill) is allowed only for the Frontend Engineer under the safeguards in `CLAUDE.md` ("Figma Rules"). The file has a single top-level page (`0:1`); ask for a node-specific URL (`?node-id=`) when a particular frame is needed.

The screenshots in `assets/` and `docs/design/figma-reference.md` are reference copies for comparison and recording only; they do not replace Figwright (see "Local Design References" in `CLAUDE.md`). Never guess fonts, spacing or other values that screenshots cannot verify.

Do not independently redesign screens unless explicitly requested.

## Before implementation

1. Inspect the relevant Figma frames.
2. Identify page layouts.
3. Identify reusable components.
4. Review typography.
5. Review colors and spacing.
6. Identify icons and assets.
7. Identify interactive states.
8. Identify responsive variations.
9. Inspect existing frontend components.
10. Identify opportunities to reuse existing code.

## Implementation requirements

Match the supplied design as closely as reasonably possible.

Pay attention to:

- Layout.
- Spacing.
- Typography.
- Font weights.
- Colors.
- Borders.
- Shadows.
- Component dimensions.
- Alignment.
- Icons.
- Images.
- Responsive behavior.
- Interactive states.

## React implementation

- Use functional React components.
- Use TypeScript.
- Reuse existing components.
- Avoid unnecessary duplication.
- Keep components focused.
- Follow the existing styling approach.
- Preserve application routing and state conventions.

## Responsive behavior

Implement layouts that work across the screen sizes specified by the design.

Do not assume desktop-only behavior.

## Interactive behavior

Implement relevant states, including:

- Hover.
- Focus.
- Active.
- Disabled.
- Loading.
- Error.
- Empty.
- Success.

## Missing design information

If a required design detail is unavailable:

- Do not invent a major design decision.
- Use existing project conventions where reasonable.
- Document the assumption.
- Ask the orchestrator when clarification is needed.

## Verification

Compare the implemented interface against the supplied design.

Check:

- Visual alignment.
- Spacing.
- Typography.
- Component behavior.
- Responsive layouts.
- Accessibility.

## Completion criteria

The implementation must:

- Follow the supplied Figma design.
- Reuse appropriate existing components.
- Work responsively.
- Follow project conventions.
- Have relevant frontend tests.