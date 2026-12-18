# fileprovider — Image processing

Files: `src/file-provider.ts:170-247` (the fluent methods), `src/image-processor.ts` (the processing, on `sharp`).

## The methods

Each returns a clone of the provider with one more operation; the original is unchanged.

| Method | Effect |
|---|---|
| `scale(width: number \| null, height: number \| null = null)` | fit in the box, proportions kept; one side alone is enough |
| `cover(width, height)` | fill the box, the overflow cut around the centre |
| `pad(width, height, background = '#000000')` | fit in the box and fill the rest |
| `crop(width, height, x = null, y = null)` | without `x`, a cover; with `x`, the zone at `(x, y)` |
| `rotate(angle)` | counter-clockwise, in degrees |
| `flip(direction = 'horizontal')` | `horizontal` mirrors left and right; any other value mirrors top and bottom |
| `grayscale()` | |
| `blur(amount = 5)` | |
| `watermark(image: string \| Buffer, position = 'bottom-right', padding = 10)` | `image`: the path of a **local** file, or a content. Positions: `top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom`, `bottom-right` and the synonyms of the PHP library (`src/image-processor.ts:49-82`); an unknown name anchors top left |
| `quality(quality)` | 90 when never called; ignored by PNG and GIF; the first call wins |
| `format(format)` | `jpg`, `png`, `gif`, `webp`, `avif`; the format of the source when never called; the first call wins |

```typescript
const thumbnail = await provider.cover(200, 200).read('@blfs/images/photo.jpg');

await provider.scale(1600).quality(85).format('webp').write('@blfs/images/photo.webp', upload);
```

## When the chain applies

- Only in `read()`, `readStream()`, `write()`, `writeStream()` of the clone that carries it, and only when an operation, a quality or a format is stacked (`hasProcessing()`, `src/file-provider.ts:573-578`).
- Only on `image/jpeg`, `image/png`, `image/gif`, `image/webp`, `image/avif` (`PROCESSED_MIME_TYPES`, `src/image-processor.ts:17`). SVG, BMP, TIFF, PDF, text: returned untouched (measured on the build, 2026-12-09: `provider.scale(10).read('@blfs/doc.txt')` gives the text).
- Only when `sharp` is installed. Without it the content is returned untouched and nothing tells it; `new ImageProcessor().isAvailable()` answers.

MIME type the decision is taken on:

| Entry point | Told by |
|---|---|
| `read()`, `write()` | the first bytes of the content, the extension of the path otherwise (`:612-620`) |
| `readStream()` | the first bytes of the stored file, then the storage (`:514-528`) |
| `writeStream()` | **the extension of the path alone** (`:332-346`): name the destination with the extension of what the stream holds |

A stream that is processed is read whole in memory, processed, and served again as a stream.

## Output

Measured on the build, 2026-12-09, on a 400 × 300 JPEG:

| Call | Result |
|---|---|
| `scale(200).read(…)` | JPEG 200 × 150 |
| `cover(100, 100).read(…)` | JPEG 100 × 100 |
| `scale(100).format('webp').format('png').read(…)` | WebP 100 × 75 — the first `format()` wins |
| `format('bmp').read(…)` | `ImageProcessorError: Unsupported output format: bmp` (same for `tiff`, `tif`) |
| `scale(0).read(…)` | `ImageProcessorError: Expected positive integer between 1 and 100000000 for width but received 0 of type number` — the message of `sharp`, the error of `sharp` as `cause` |

- A format name the processor does not know encodes a JPEG (`:139-140`).
- An animated GIF keeps every frame when the output is a GIF, its first frame otherwise; `rotate()` on an animated GIF → `ImageProcessorError: Unable to rotate an animated image.` (`:304`).
- **`format()` changes the bytes, not the name**: `write('@blfs/a.jpg', …)` after `format('webp')` stores a WebP under `a.jpg`. Name the destination accordingly.

## `ImageProcessor` alone

`new ImageProcessor(driver: string | null = null)`; `await isAvailable()`; `supports(mimeType)`; `await isProcessable(mimeType)`; `await process(contents: Buffer, mimeType, operations: IImageOperation[], quality = null, format = null): Buffer`. The provider builds its own; use it directly to process a content that is not stored.

## Rendering against PHP

The rendering aimed at is the one of the PHP `gd` driver. Differences measured (README, "Differences with the PHP package"): `blur(n)` is the same up to 10 within 3 levels per channel, softer beyond; `rotate` by a free angle can differ by one pixel in size; BMP and TIFF are not processed.
