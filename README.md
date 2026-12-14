# To-Do Circular Progress

A RemNote plugin that automatically displays a circular progress ring on every bullet and opened document showing how many of its child to-dos exist and how many have been marked done.

## Features

- **Per-Bullet Circular Progress Rings**: Renders circular progress SVG badges directly on every bullet row that has child or nested to-dos (including collapsed bullets), showing live completion counts/percentages in light and dark mode.
- **Opened Document Progress Bar (`DocumentBelowTitle` / `PaneHeader`)**: Displays a summary circular progress bar directly beneath the title (or in the pane header) of the currently opened document, with a theme-matched **Direct only / All to-dos** toggle button and an expandable checklist (`View N`) featuring **Remaining / All** filters to jump straight to any task.
- **Synchronized Direct vs. Nested Scope Toggle**: Clicking **Direct only / All to-dos** on the document banner or pane header—or running **`/tdscope`** / **Toggle To-Do Scope (Direct Children vs. All Nested)** from the Command Palette—immediately updates both the document summary and all per-bullet progress rings.
- **Fast Live Updates**: Uses timestamp-based status caching and in-memory snapshot reuse so scope toggles and theme changes apply instantaneously while edits and checkbox changes stay synced automatically.
- **Light & Dark Mode Support**: Adapts automatically to RemNote's light and dark themes with transparent iframe frames.
- **Customizable Settings**:
  - **To-do Counting Scope**: Default scope (`All nested sub-bullets` or `Direct child bullets only`), synchronized with the inline toggle button.
  - **Show Progress on Bullets**: Toggle inline bullet rings on or off.
  - **Opened Document Progress Position**: Below Document Title (default), Pane Header Bar, Both, or Hidden.
  - **Progress Label Format**: `Done / Total` (`2/5`), `Percentage` (`40%`), `Count & Percentage` (`2/5 · 40%`), or `Circular Ring Only`.
  - **Progress Ring Accent Color**: Blue, Indigo, Teal, Amber, or Neutral Slate (100% complete turns emerald green).
  - **Bullet Ring Size**: Compact (`13px`), Medium (`15px`), or Large (`18px`).
  - **Hide Document Progress When Empty**: Avoids clutter on documents without to-dos (stays visible in Direct mode if nested to-dos exist so you can toggle back easily).

## Installation in RemNote

### Option A: Load the Built Plugin (`PluginZip.zip`)
1. Run `npm install` and `npm run build` to generate `PluginZip.zip`.
2. In RemNote, go to **Settings → Plugins → Build → Upload Plugin** (or **Build → Develop from localhost** with `npm run dev`).

### Option B: Develop / Run Live from Localhost
1. Install dependencies and start the local dev server:
   ```bash
   npm install
   npm run dev
   ```
2. Open RemNote and go to **Settings → Plugins → Build → Develop from localhost**.
3. Enter `http://localhost:8080` and click **Load**.
