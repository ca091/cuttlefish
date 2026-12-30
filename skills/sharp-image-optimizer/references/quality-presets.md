# Quality and format guidance

Use these values as starting points, not guarantees. Validate against representative images and actual rendered dimensions.

## Format selection

| Content | Preferred output | Starting point | Notes |
|---|---|---:|---|
| Photographs | WebP | quality 76–82 | Good default for compatibility, speed, and size |
| Photographs where encoding time is acceptable | AVIF | quality 45–55 | Often smaller; encoding is slower |
| JPEG fallback | JPEG | quality 78–84, mozjpeg | Use progressive output |
| UI screenshots with text | WebP or PNG | WebP 82–88 | Inspect small text and sharp edges |
| Flat graphics with transparency | PNG | compression 9 | Enable palette only after visual comparison |
| Complex alpha/translucency | WebP or full-colour PNG | WebP 80–88 | Palette PNG can introduce banding |

## Dimensions

- Determine width from actual CSS/layout usage and device pixel ratio.
- A common responsive set is 480, 960, and 1440 pixels, but derive variants from the product layout.
- Avoid generating a larger image than the source.
- Preserve aspect ratio unless a deliberate crop is required.
- Provide intrinsic width and height in markup to reduce layout shift.

## Encoder controls

- JPEG: `quality`, `mozjpeg`, and progressive scans.
- PNG: lossless compression level; palette mode is quantized and therefore can be visually lossy.
- WebP: `quality` and `effort`; use lossless only when the content requires it.
- AVIF: `quality` and `effort`; expect much slower encoding at high effort.

## Verification sample

For a batch, inspect at least:

1. The largest input.
2. The file with the greatest percentage reduction.
3. A detailed photo.
4. A screenshot containing small text.
5. A transparent image, when present.

Check at 100% zoom and at the actual application-rendered size. File-size reduction alone is insufficient evidence of acceptable quality.
