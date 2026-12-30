---
name: sharp-image-optimizer
description: Safely audit, resize, compress, or convert repository images with Sharp in pnpm/Node.js web projects. Use when the user asks to reduce image asset size, optimize PNG/JPEG/WebP/AVIF files, generate modern image formats or responsive variants, investigate oversized frontend images, or build an image optimization workflow. Default to dry-run analysis; never overwrite source images without explicit approval.
compatibility: Requires Node.js 20.9+ and the sharp package. Designed for pnpm projects and static/build-time assets, not browser-side upload compression.
---

# Sharp Image Optimizer

Optimize repository image assets with a measurable, reversible workflow. Treat image quality and Git safety as part of correctness: a smaller file that looks wrong or destroys the only source is not a successful optimization.

## Scope

Use this skill for repository or build-time images such as `public/`, `assets/`, documentation screenshots, landing-page media, thumbnails, and generated responsive variants.

Do not use it for:

- Browser-side compression of user-selected files. Use a browser-compatible library such as `browser-image-compression`.
- Dynamic transformation of large remote libraries. Prefer an image CDN or framework image service.
- SVG optimization. Use an SVG-specific tool such as SVGO.
- AI image generation or semantic image editing.

## Safety contract

1. Inspect `git status --short` before planning changes. Existing changes belong to the user.
2. Resolve exact input files or directories. Never infer `/`, a home directory, or the repository root as a recursive replacement target.
3. Start with dry-run mode. Report projected results before modifying images.
4. Prefer `--apply`, which writes to a separate output directory and preserves sources.
5. Use `--replace` only after the user explicitly approves replacement. The bundled script creates backups before atomic replacement.
6. Never install `sharp`, rewrite imports, or update image references unless the user authorizes that change.
7. Do not claim visual quality is preserved solely from byte size. Inspect a representative sample after writing outputs.

## Workflow

### 1. Establish intent and constraints

Determine:

- Exact input path(s).
- Whether the user wants same-format compression or WebP/AVIF conversion.
- Maximum rendered dimensions, based on actual UI usage rather than arbitrary thresholds.
- Whether transparency, animation, colour profiles, or metadata must be preserved.
- Whether outputs should be separate files or replace sources.

If these choices materially change output, ask one concise question. Otherwise choose conservative defaults and state them.

### 2. Inspect the project

Check:

```bash
git status --short
pnpm why sharp
```

Locate exact references to candidate images before resizing them. Prefer repository-native search and existing image components or conventions. Avoid processing generated folders such as `.nuxt`, `dist`, `node_modules`, output directories, or backup directories.

If `sharp` is missing, explain why it is needed and ask before running:

```bash
pnpm add -D sharp
```

Use a production dependency instead when Sharp executes in deployed server code.

### 3. Choose settings

Read [quality-presets.md](references/quality-presets.md) when choosing formats, quality, or dimensions.

Default priorities:

1. Reduce dimensions to actual display requirements with `withoutEnlargement`.
2. Correct EXIF orientation.
3. Select an appropriate output format.
4. Tune encoder quality and effort.
5. Strip metadata unless requirements say otherwise.

Avoid palette PNG for complex transparency unless the user accepts quantization. The bundled script enables it only with `--palette`.

### 4. Run a dry-run

The script requires explicit paths. A dry run leaves images untouched and creates a report only when requested. Choose a new report path for each run.

```bash
node .agents/skills/sharp-image-optimizer/scripts/optimize-images.mjs \
  public/images/landing \
  --format=webp \
  --quality=78 \
  --max-width=1600 \
  --report="$(mktemp -d /tmp/sharp-image-XXXXXX)/report.json"
```

Review:

- Files discovered and skipped.
- Original and projected byte sizes.
- Dimension changes.
- Files that would become larger.
- Errors, animated files, or unsupported formats.

Test one representative file before a large directory.

### 5. Apply safely

Write outputs to a separate subdirectory of the workspace. The script refuses existing output, backup and report files. If two inputs would produce the same path (for example, `hero.jpg` and `hero.png` converted to WebP), run them separately with different output directories.

```bash
node .agents/skills/sharp-image-optimizer/scripts/optimize-images.mjs \
  public/images/landing \
  --format=webp \
  --quality=78 \
  --max-width=1600 \
  --output-dir=.optimized-images \
  --apply
```

Only after explicit approval, replace same-format sources with backups:

```bash
node .agents/skills/sharp-image-optimizer/scripts/optimize-images.mjs \
  public/images/landing \
  --format=keep \
  --quality=80 \
  --backup-dir=.sharp-originals \
  --replace
```

`--replace` deliberately rejects format conversion. Generate modern formats separately, update references, verify rendering, and remove obsolete sources only in a distinct user-approved step.

### 6. Verify

After writing outputs:

1. Compare report totals and confirm every intended file has a result.
2. Inspect representative outputs with the available image viewer:
   - largest file;
   - transparent PNG, if present;
   - high-detail photo;
   - text/UI screenshot;
   - smallest output or strongest reduction.
3. Run the narrowest relevant build or lint check when references or code changed.
4. Recheck `git diff --check` and `git status --short`.
5. Search for unresolved old extensions after format conversion.

## Report format

Return:

```markdown
## Image optimization result

- Scope: <paths>
- Mode: dry-run | separate output | replace with backup
- Settings: <format, quality, dimensions>
- Files: <total / optimized / skipped / failed>
- Size: <before> → <after> (<percent saved>)
- Output or backup location: <path>
- Verification: <visual/build checks performed>
- Follow-ups: <reference updates or exceptions>
```

Call projected values “estimated” or “dry-run results”; do not describe them as applied changes.

## Bundled script

Run `node scripts/optimize-images.mjs --help` for all options. The script:

- accepts only explicit workspace paths;
- scans JPEG, PNG, WebP, and AVIF files;
- skips animation and unsupported inputs;
- auto-orients and optionally resizes without enlargement;
- supports same-format output plus JPEG, PNG, WebP, and AVIF;
- defaults to dry-run;
- refuses larger output unless `--allow-larger` is explicit;
- writes separate outputs with `--apply`;
- backs up then atomically replaces only with `--replace`;
- prints a Markdown summary and optionally writes a JSON report.
