# ADR 001: Code Showcase Strategy and Architecture Decisions

**Status**: Proposed

**Date**: 2026-05-21

---

## Context

The RetailZero demo showcases an AI-driven commerce experience protected by Auth0 Native Passkeys, My Account API, Token Vault, CIBA, and Fine-Grained Authorization. Demo viewers see the chat interface and the UX, but architects and technical decision-makers want to see the code that powers each Auth0 pillar without interrupting the flow or screensharing into an IDE.

The team needs a mechanism to surface code snippets from the live codebase, keep them in sync with source files automatically, and present them with narrative context so the business value is clear. This ADR documents the strategic decisions made to achieve that.

---

## Decisions

### D1: Anchor Comments vs Hard-Coded Line Numbers for Snippet Extraction

**Decision**: Use anchor comments (e.g., `// SHOWCASE_START: passkey_verify` and `// SHOWCASE_END: passkey_verify`) in source files. Build-time loader scans for these markers instead of trusting hard-coded line numbers.

**Alternatives Considered**:

1. **Hard-coded line numbers** (simpler initially, brittler): Specify `{ file: "src/...", lines: 63-125 }` in metadata. The loader reads the file and extracts those lines. Problem: future refactors shift code. A colleague moves a function down 10 lines, the build-time loader silently captures wrong code, and the gallery shows the wrong snippet. No CI check catches this.

2. **Anchor comments** (slightly more setup, durable): Add comment markers in source files. The loader scans for them. If anchors drift or are removed, the build fails with a clear error message. Force the implementer or a reviewer to acknowledge the change.

**Chosen**: Anchor comments.

**Consequences**:

- **Positive**: Snippets remain correct even after refactors. Anchors move with code. Easier to audit (comments are visible). Build fails loudly if an anchor is missing, preventing silent bugs.
- **Negative**: Requires adding five pairs of comments to source files (one-time overhead). Slightly more infrastructure to maintain the anchor naming convention.
- **Mitigation**: Document the anchor format clearly. Add a style guide entry so future contributors know to update anchors if they move the code.

---

### D2: Shiki vs Prism for Syntax Highlighting

**Decision**: Use Shiki (v1.x) for build-time syntax highlighting.

**Alternatives Considered**:

1. **Shiki** (build-time, accurate, larger install): Renders syntax-highlighted HTML at build time. Tree-sitter powered tokenization. ~8-10 MB npm install, but zero client-side overhead. Beautiful output.

2. **prism-react-renderer** (runtime, compact, familiar): Smaller install (~2.5 MB), highlights at runtime in the browser. Narrower theme support. Adds ~30 KB to the client bundle.

3. **highlight.js** (build-time alternative): Similar to Shiki in approach, but regex-based tokenization is less accurate for complex TypeScript.

**Chosen**: Shiki.

**Consequences**:

- **Positive**: All highlighting work happens at build time. Client receives pre-rendered HTML, zero highlighting overhead. Accurate TypeScript and JSX tokenization. Beautiful themes that can integrate with Tailwind.
- **Negative**: Large npm install (~8-10 MB) adds to dev environment setup time. Slower first-build (but subsequent builds hit cache). If highlighting rules need runtime customization, Shiki is harder to extend.
- **Mitigation**: Document build dependencies in README. Cache node_modules in CI/CD. If runtime customization is needed later, switch to Prism or highlight.js with documented trade-offs.

---

### D3: Snippet Display: Full File vs Windowed Excerpt

**Decision**: Display windowed excerpts (20-50 lines per snippet), not full files.

**Alternatives Considered**:

1. **Full file**: Load the entire source file and display it. User can scroll. Comprehensive but overwhelming.

2. **Windowed excerpt** (chosen): Extract a focused 20-50 line window that captures the key integration point. Show line numbers and syntax highlighting. Optionally link to secondary files for deeper reading.

**Chosen**: Windowed excerpt.

**Consequences**:

- **Positive**: Each slide tells a story in ~30 seconds. Viewers get the integration touchpoint without scrolling fatigue. Payload is manageable (5 snippets × ~10 KB = ~50 KB total). Mobile-friendly.
- **Negative**: Developers may want to see more context. Mitigated by: line numbers for easy reference, secondary file links ("see also"), and the understanding that this is a demo artifact, not a learning resource.

---

### D4: Entry Point Location: Top Bar vs Modal vs Dedicated Route

**Decision**: Full-page route at `/showcase`, linked from the top bar and optionally from the home page.

**Alternatives Considered**:

1. **Modal overlay**: Pop a modal over the chat interface. Pro: doesn't interrupt flow. Con: competes with existing modals (auth gate, CIBA card), confusing for projector demos.

2. **Top bar link** + **full-page route**: Add a "Code tour" link in the top bar. Link navigates to `/showcase` as a full-screen, immersive experience. Con: requires leaving the main chat interface.

3. **Home page CTA**: Add a card on the home page ("Explore the code") that links to `/showcase`.

**Chosen**: Full-page route at `/showcase`. Entry point: top bar link (primary) + home page CTA (optional secondary).

**Consequences**:

- **Positive**: Immersive, focused viewing experience. No modal fatigue. Keyboard navigation (left/right/ESC) works cleanly without conflicting with chat keybindings. Shareable URL (`/showcase`). Can be used for standalone demos.
- **Negative**: Requires leaving the main experience. Mitigated by: ESC key returns home instantly, link is discoverable in the top bar.

---

### D5: ESC Key Behavior: Close Route vs Modal

**Decision**: ESC key navigates back to home (`/`), not closing a modal.

**Alternatives Considered**:

1. **ESC closes modal**: If the gallery were a modal, ESC would close it and return focus to the chat. Simple but adds modal complexity.

2. **ESC navigates to /**: Full-page route; ESC key calls `router.push("/")`. Consistent with URL-based navigation.

**Chosen**: ESC navigates to `/`.

**Consequences**:

- **Positive**: ESC behavior is consistent with web conventions (ESC to exit full-screen). Projector demos can use ESC to bail out. Keyboard-only navigation is complete (navigate forward/backward with arrows, close with ESC).
- **Negative**: No change; ESC is a standard close action.

---

### D6: Build-Time vs Request-Time Snippet Loading

**Decision**: Load snippets at request time (or mark the route static if snippets never change).

**Alternatives Considered**:

1. **Build-time generation**: Bake all five snippets into a JSON file during `npm run build`. Serve static JSON. Pro: zero runtime overhead, guaranteed consistency. Con: requires a separate build step.

2. **Request-time loading**: Load snippets from disk when `/showcase` is requested. Use Next.js server components. Pro: snippets stay in sync with source without extra build logic. Con: tiny latency if files are large (negligible for 20-50 line snippets).

**Chosen**: Request-time loading (server component calling `node:fs/promises.readFile`).

**Consequences**:

- **Positive**: Snippets are always fresh; no separate build artifact to maintain. Server component keeps the loading logic out of the client bundle.
- **Negative**: Tiny latency on first request (milliseconds). Mitigated by: Next.js caching and the fact that `/showcase` is not a frequently accessed route.
- **Optional optimization**: Mark the route static with `generateStaticParams` if snippets never change, converting to build-time generation with zero runtime cost.

---

## Summary Table

| Decision | Choice | Key Trade-off |
|----------|--------|---------------|
| **D1: Snippet Extraction** | Anchor comments | One-time setup cost for durability |
| **D2: Syntax Highlighting** | Shiki (build-time) | Large npm install, zero client overhead |
| **D3: Display Approach** | Windowed excerpts (20-50 lines) | Focused narrative, not comprehensive reading |
| **D4: Entry Point** | Full-page route `/showcase` | Immersive but requires leaving chat |
| **D5: ESC Key** | Navigate to home | Standard web convention |
| **D6: Loading Strategy** | Request-time (server component) | Fresh snippets, negligible latency |

---

## Rationale: Business Alignment

Every decision prioritizes three principles:

1. **Durability**: Snippets stay in sync with source code. Anchor comments make this automatic.
2. **Operational simplicity**: No separate build artifacts, no complex cache invalidation. Load from source at request time.
3. **Demo polish**: Full-screen, keyboard-driven, immersive presentation. Keyboard-only navigation (arrows, ESC) works for projector demos.

The code gallery is not a learning resource or documentation (that role is filled by the demo guide and code comments). It is a demo artifact that lets architects see the integration in context in under 3 minutes. All decisions support that focused use case.

---

## Implementation Roadmap

See `implementation-plan.md` for the phase-by-phase task list that realizes these decisions.

