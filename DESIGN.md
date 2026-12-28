---
version: "2.0.0"
name: "SocialVerse — Beyond Social (Obsidian Editorial Salon)"
---

# DESIGN.md — SocialVerse

## 1. Visual Identity & Material System

SocialVerse is a **nocturnal editorial salon & creator network** — tactile like a print photography journal paired with an acoustic listening room. It avoids both generic SaaS blue dashboards and Instagram/X clone grids.

- **Single Source of Truth**: `frontend/src/index.css` + `ThemeProvider.jsx`. All components reference semantic CSS variables (`--bg-primary`, `--bg-surface`, `--text-primary`, `--theme-accent`, `--border-subtle`) or Obsidian Espresso / Warm Copper / Deep Garnet tokens. Never hardcode `#1E3F66`, `#3B82F6`, `#0A84FF`, `#7928CA`, or `#6558F5`.
- **Dark Mode (Default — Obsidian Espresso)**: Void `#0C090B`, Rail `#120E11`, Surface `#181316`, Elevated `#211A1E`, Bone Ink `#F2EBE2`, Warm Copper `#C9957A`, Deep Garnet `#8B1E2B`, Botanical Teal `#1A5E57`.
- **Light Mode (Smoked Parchment)**: Canvas `#F3ECE1`, Rail `#EAE1D3`, Surface `#FBF7F0`, Espresso Ink `#181214`, Aged Copper `#8A5337`.
- **Atmospheric Depth**: Static GPU-friendly radial directional lighting + ultra-subtle SVG micro-grain (`0.032` opacity) in `CinematicEnvironmentalBackdrop.jsx`. Zero heavy blur orbs or infinite CPU-draining spin loops.

## 2. Typography Trio

- **Editorial Display (`font-serif` / `font-editorial`)**: `'Instrument Serif', Georgia, serif` — headlines, salon titles, pull-quotes, mastheads, profile statements.
- **UI & Navigation (`font-display`)**: `'Sora', 'Plus Jakarta Sans', sans-serif`.
- **Feed & Body Copy (`font-sans`)**: `'Plus Jakarta Sans', -apple-system, sans-serif`.
- **Handles, Telemetry & Counters (`font-mono`)**: `'IBM Plex Mono', monospace` with `tabular-nums`.

## 3. Motion Language

- Global `<MotionConfig reducedMotion="user">` in `App.jsx`.
- Editorial bezier: `[0.22, 1, 0.36, 1]`.
- Route entrances: directional fade-rise (`y: 10 -> 0`, `280ms`).
- Spring indicators: shared `layoutId` active nav pip & tab indicator.
- Tactile press: gentle scale feedback (`0.98`) on studio actions.

## 4. Per-Page Composition Identity

- **Onboarding (`/welcome`)**: Asymmetric editorial magazine hero, real photography diptych/collage stage, interactive tabbed preview (`Feed`, `Chat`, `AudioSpace`), non-overlapping bottom-right cookie consent.
- **Home Feed (`/`)**: Frameless copper-ring story strip, calm hairline composer, scope switcher with animated underline, varied editorial post formats, honest empty states (never fabricated metrics or fake users).
- **Explore (`/explore`)**: Asymmetric editorial masonry spread.
- **Reels (`/reels`)**: Edge-to-edge vertical cinema player with floating frosted dock.
- **Stories (`/stories`)**: Full-screen tactile card deck with segmented copper timer bar.
- **Messaging (`/chat`)**: Calm split-pane correspondence desk, warm copper sent bubbles, real Socket.IO presence.
- **AudioSpace & Night Lounge**: Nocturnal acoustic stage with radial sound rings & real waveform canvas.
- **Profiles (`/profile`)**: Magazine masthead banner, serif bio statement, refined masonry gallery.

## 5. Integrity & Visual QA

- **Zero fake data**: Empty API responses render honest empty states with clear actions (demo showcase stays strictly behind manual `import.meta.env.DEV` controls).
- Verify desktop (`1440x900`) and mobile (`375x812`) sequentially via `visual-qa` (`capture.py`) and inspect every screenshot via `read_file`.
