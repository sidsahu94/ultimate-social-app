---
version: "1.0.0"
name: "SocialVerse — Editorial Obsidian Espresso & Copper Social Platform"
---

# DESIGN.md — SocialVerse

## 1. Visual Theme & Atmosphere

SocialVerse is a **creator-first editorial social network**. Instead of generic SaaS blue dashboards, it pairs warm **Obsidian Espresso** (`#0D0A0C` / `#141013` / `#1A1518`) surfaces with **Warm Sand** (`#EFE7DC`) typography, **Warm Copper** (`#C9957A`) accents, and **Garnet** (`#8B1E2B`) semantic indicators (plus a calibrated light editorial mode `#EFE8DD`).

- **Single Source of CSS Truth**: `frontend/src/index.css` + `ThemeProvider.jsx` own all tokens. Never hardcode `#1E3F66`, `#0A84FF`, `#7928CA`, or blue/purple gradient hero banners inside feed components.
- **Feed-First Hierarchy**: Stories, post composer, and real visual posts lead immediately above the fold. No oversized "Dashboard" greeting boxes, spinning sun icons, or tagline banners.
- **Non-Blocking Overlays**: Cookie consent and toasts sit in clean bottom-left / top-right slots without overlapping `RightSidebar` (`Trending Now`).

## 2. Typography

- **Headings**: `'Sora', 'Plus Jakarta Sans', sans-serif`
- **Body / Feed Copy**: `'Plus Jakarta Sans', -apple-system, sans-serif`
- **Handles / Counters**: `font-mono` with `tabular-nums`

## 3. Visual QA

Verify both desktop (`1440x900`) and mobile (`375x812`) via `.agents/workflows/visual-qa.md` after every UI edit.
