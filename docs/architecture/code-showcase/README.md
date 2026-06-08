# Code Gallery Showcase: Design Document

## Executive Summary

The demo viewer watches the UX of agentic commerce unfold in the chat interface, but architects and technical buyers in the room need proof that the integration is real. They want to see the code that powers each Auth0 pillar without having to stop the demo and screenshare into an IDE.

The code gallery addresses this gap with a full-screen `/showcase` route that cycles through five curated code snippets, one per pillar. Each slide pairs live-read source code (syntax-highlighted, side-by-side with line numbers) against a narrative panel that explains what the snippet proves and why it matters for operational expense reduction and go-to-market velocity.

Key properties:

- **Snippets are live-read from real files at build time** using anchor comments, so they stay in sync forever. No hand-curated copies drift apart from production code.
- **Full-screen immersive design**: code on the right, narrative on the left. Keyboard-driven (arrow keys to navigate, ESC to exit). Optional dot pagination and "See also" links for follow-on reading.
- **Builds into the app, not a separate tool**: hosted at `/showcase` alongside the main experience, linkable from the top bar or home page.
- **Demonstrates the "heavy lifting is in Auth0, not the app" thesis**: each snippet shows an integration touchpoint that would require substantial bespoke code if the application owned it instead of delegating to Auth0.

The business value is two-fold. First, operational expense drops because the application code stays focused on commerce logic and identity state is managed entirely by Auth0 (passkeys, factors, token vault, authorization policies). Second, time-to-market accelerates because new identity requirements can ship by configuring Auth0, not rebuilding the application's authentication plumbing.

## The Five Pillars

1. **Native Passkeys API** (WebAuthn ceremony: client + server dance)
2. **My Account API** (self-service factor and connected account management)
3. **Token Vault** (third-party token retrieval with Strava federation)
4. **Async Authorization via CIBA** (out-of-band approval for high-value purchases)
5. **Fine-Grained Authorization** (relationship-based access policy on order data)

Each pillar occupies one full-screen slide. A technical buyer can walk through all five in under 3 minutes. The same narrative copy reinforces the demo guide so the UX tour and the code tour tell the same story.

## User Flow

1. Viewer clicks "Code tour" in the top bar (or a CTA card on the home page).
2. Route navigates to `/showcase` and renders slide 1 (Passkeys).
3. Left arrow or left keyboard arrow steps backward; right arrow steps forward.
4. Dot pagination lets viewers jump to a specific pillar.
5. ESC key or a close button returns to home (`/`).
6. On mobile (narrow viewport): panels stack vertically (narrative on top, code below).

## Why Anchor Comments Over Hard-Coded Line Numbers

The user specified that snippets must be live-read at build time from the real codebase. Hard-coded line numbers become brittle fast: a future refactor shifts a function down ten lines and the build-time loader silently captures the wrong code. Anchor comments make the snippet durable:

```typescript
// SHOWCASE_START: passkey_challenge
const data = await passkeyChallenge(args);
// SHOWCASE_END: passkey_challenge
```

The loader scans for these markers instead of trusting line numbers. When the function moves, the markers move with it. One-time setup cost (adding five pairs of comments), unlimited robustness.

## Syntax Highlighter Recommendation

**Recommendation: Shiki (v1.x)**

Shiki is a tree-sitter powered syntax highlighter that runs at build time. It produces styled HTML with accurate tokenization for TypeScript, JSON, and bash. Key properties:

- **Build-time rendering**: syntax-highlighted HTML is pre-rendered and shipped to the browser as static markup. Zero JavaScript cost in the browser for highlighting.
- **Beautiful output**: ships with themes (Nord, GitHub Dark, Dracula, etc.). The app already uses a custom Tailwind palette; Shiki's CSS can be embedded or output as inline styles.
- **Large npm install**: adds ~8-10 MB to node_modules, but this is a dev-time cost, not shipped to clients.
- **Alternative: prism-react-renderer**: 2.5 MB install, smaller, runtime highlighting. Downside: the highlighter runs in the browser (adds ~30 KB to the client bundle) and offers narrower theme support.

For a production demo app, Shiki's build-time approach is worth the dev install size because it ships nothing extra to clients and produces the cleanest output. Prism is viable if install size is a concern.

## Performance

- Each snippet is 20-50 lines of TypeScript or JavaScript.
- Syntax-highlighted HTML is ~5-15 KB per snippet.
- Five snippets total: ~75 KB of highlighted code. Acceptable for a full-screen route.
- If using Shiki at build time, all highlighting happens during `npm run build`. Request to `/showcase` is instant (pure SSR or static pre-render).
- If using Prism (runtime), browser pays a small (~30 KB) script overhead on first load, but subsequent carousel navigation is instant (code is already rendered).

## Visual Reference

See `system-design.md` for ASCII mockups of the top bar entry point, a full slide layout, and mobile stacking behavior.

## Next Steps for the Implementer

1. **Snippet curation phase**: Read `system-design.md` to see the exact file paths, line ranges (or anchor names), and full inline code for each pillar.
2. **Anchor placement**: Add `// SHOWCASE_START:` and `// SHOWCASE_END:` comments to each source file per the curation spec.
3. **Snippet loader**: Create `src/lib/showcase/snippets.ts` (metadata) and `src/lib/showcase/loader.ts` (anchor-based file reader).
4. **Highlighter integration**: Install Shiki and wrap it in `src/lib/showcase/highlight.ts`.
5. **Route + components**: Create `/showcase` route and carousel UI (Gallery, Slide, CodePanel, NarrativePanel).
6. **Entry point**: Add a "Code tour" link to the TopBar, optionally add a CTA card on the home page.
7. **Testing**: Verify all five slides load, keyboard navigation works, ESC returns home, mobile layout stacks correctly.

Detailed phase-by-phase tasks are in `implementation-plan.md`.
