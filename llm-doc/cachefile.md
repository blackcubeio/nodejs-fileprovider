# fileprovider — `CacheFile`

File: `src/cache-file.ts`. Values marked "measured" were read on the build on 2026-12-09.

## Construction

```typescript
const cacheFile = new CacheFile({ fileProvider: provider, cachePath: '/srv/app/public/cache', cacheUrl: '/cache' });
```

`ICacheFileOptions` (`src/file-provider.interfaces.ts:79-89`): `fileProvider` (required), `cachePath` (absolute folder, served by the web server), `cacheUrl` (its public URL). One instance for the application; `from(path)` and every image method return a clone, so the configured instance is never changed.

## Methods

| Method | Does |
|---|---|
| `from(path)` | a clone for a stored file, nothing stacked |
| `scale`, `cover`, `pad`, `crop`, `rotate`, `flip`, `grayscale`, `blur`, `watermark`, `quality`, `format` | same signatures as `FileProvider` (`image.md`); each adds its token to the name |
| `webp()`, `png()`, `jpg()` | `format('webp')`… |
| `thumbnail(width: number \| null, height: number \| null = null)` | a preview; a single dimension makes it square |
| `await getUrl()` | the URL of the derived file, written in the cache folder when it is not there yet |
| `await svg(options: Record<string, string> = {}, inline = true)` | the content of an SVG with the options as attributes of its root; `inline = false`: the URL of the cached file |
| `await svgFile()` | `svg({}, false)` |

There is no string conversion: where PHP writes `(string) $cacheFile`, write `await cacheFile.getUrl()`.

## Cached name

`<folder>/<name>-<hash>.<extension>` under `cachePath`, the hash being the first 6 characters of `sha1(relativePath + tokens)` (`:361-377`). Tokens, in call order (`:86-166`):

| Call | Token |
|---|---|
| `scale(w, h)` | `\|scale-<w or 0>x<h or 0>` |
| `cover(w, h)` | `\|cover-<w>x<h>` |
| `pad(w, h, bg)` | `\|pad-<w>x<h>-<bg>` |
| `crop(w, h)`, `crop(w, h, x, y)` | `\|crop-<w>x<h>`, `\|crop-<w>x<h>-<x>,<y>` |
| `rotate(a)` | `\|rotate-<a as PHP writes a float>` |
| `flip(d)` | `\|flip-<d>` |
| `grayscale()` | `\|grayscale` |
| `blur(n)` | `\|blur-<n>` |
| `watermark(image, position, padding)` | `\|watermark-<md5 of image>-<position>-<padding>` |
| `quality(q)` | `\|quality-<q>` |
| `format(f)` | `\|format-<f>` |
| `thumbnail(w, h)` | `\|thumbnail-<w>x<h>` |

Measured:

| Call | URL |
|---|---|
| `from('@blfs/images/photo.jpg').scale(1600).getUrl()` | `/cache/images/photo-8f75f0.jpg` (`sha1('images/photo.jpg\|scale-1600x0')`) — the name PHP gives |
| `from('@blfs/contents/12/photo.jpg').getUrl()` | `/cache/contents/12/photo-75bc92.jpg` — no call: the file as it is, still hashed |
| `from('@blfs/contents/12/photo.jpg').cover(100, 75).grayscale().webp().getUrl()` | `/cache/contents/12/photo-8ed703.jpg` — **the extension stays the one of the source**; the file holds a WebP 100 × 75 |
| `from('@blfs/contents/12/photo.jpg').thumbnail(200).getUrl()` | `/cache/contents/12/photo-49426b.jpg` |
| `from('@blfs/docs/report.pdf').thumbnail(200, 200).getUrl()` | `/cache/docs/report-2dde22.png` — the icon of the extension |
| `from('@blfs/icons/check.svg').svgFile()` | `/cache/icons/check.svg` — an SVG is cached under its relative path, no hash |

## Outcomes of `getUrl()` and `svg()`

| Situation (measured) | Result |
|---|---|
| no `from()`, an empty path, a missing file | `''` |
| `cachePath` absent | `FileProviderError: cachePath is not configured.` |
| `cacheUrl` absent | `FileProviderError: cacheUrl is not configured.` |
| the cached file exists | its URL; the source is checked for existence, not read nor processed again |
| an image that cannot be processed | `ImageProcessorError` |

## `thumbnail()` (`:152-166`, `:311-345`)

| Source extension | Cached file |
|---|---|
| `png`, `jpg`, `jpeg`, `gif`, `webp`, `avif` | the image covered to the dimensions |
| `svg` | the SVG as it is |
| anything else | `resources/filetypes/<extension>.png` of the package, `file.png` when the extension has no icon; the cached file is a `.png` |

`CacheFile.FILETYPE_ICONS_PATH` is the folder of the icons, shipped in `dist/resources/filetypes/` (31 files on the build).

## `svg()`

```typescript
await cacheFile.from('@blfs/icons/check.svg').svg({ class: 'w-5 h-5', 'aria-hidden': 'true' });
// <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" class="w-5 h-5" aria-hidden="true"><path d="M0 0"/></svg>
```

- The file is copied to the cache, read from there, and the options are set as attributes of the root `<svg>` (`SvgSerializer`, `src/svg-serializer.ts`); without options the content is returned as it is stored.
- A malformed SVG is returned untouched, except two forms the XML parser repairs: a space inside `/>` and a bare `&`.

## Cache lifetime

Nothing deletes a cached file, and a source replaced under the same path keeps its cached derivatives: the name depends on the path and the calls only. Replace a file under a new name, or empty the cache folder.
