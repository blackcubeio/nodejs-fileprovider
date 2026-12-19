# API — CacheFile

Fluent file/image helper with filesystem caching and deterministic filename generation. Wraps `FileProvider` to
produce cached URLs for templates and inline SVG content.

## Constructor

```typescript
import { CacheFile } from '@blackcube/nodejs-fileprovider';

const cacheFile = new CacheFile({
    fileProvider: provider,
    cachePath: '/var/www/public/assets',   // local cache directory
    cacheUrl: '/assets',                   // public URL base
});
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `fileProvider` | `FileProvider` | — | FileProvider instance (required) |
| `cachePath` | `string` | absent | Cache directory, absolute |
| `cacheUrl` | `string` | absent | Cache URL |

Throws a `FileProviderError` if `cachePath` or `cacheUrl` is not configured when generating output.

## from

Returns a new `CacheFile` configured for the given path. The instance the application built is never changed.

```typescript
const file = cacheFile.from('@blfs/images/photo.jpg');
```

## Generating URLs (getUrl)

`getUrl()` gives the cached URL. The cache filename is deterministic: `{filename}-{hash}.{ext}` where hash =
`sha1(relativePath + opsHash)`, its first 6 characters — the name the PHP gives for the same calls.

```typescript
// Simple URL (no processing)
const url = await cacheFile.from('@blfs/images/photo.jpg').getUrl();

// With image processing
const scaled = await cacheFile.from('@blfs/images/photo.jpg').scale(1600).getUrl();
// '/assets/images/photo-8f75f0.jpg', in PHP and here
```

Returns an empty string if the path is empty or the file does not exist.

```typescript
const missing = await cacheFile.from('@blfs/missing.jpg').getUrl();
// ''
```

## Image processing (fluent)

Same pipeline as `FileProvider`. Each call returns a new `CacheFile` instance. The processing is applied when the
cached file is generated.

### scale

Scale proportionally. At least one dimension required.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').scale(1024).getUrl();

const byHeight = await cacheFile.from('@blfs/photo.jpg').scale(null, 600).getUrl();
```

### cover

Fill area and crop overflow.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').cover(800, 600).getUrl();
```

### pad

Contain in area with background color.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').pad(1920, 1080, '#ffffff').getUrl();
```

### crop

Crop to dimensions at a specific position. Without a position, the image is scaled to fill the area first, exactly
like `cover()` — it is not a cut out of the original.

```typescript
const centred = await cacheFile.from('@blfs/photo.jpg').crop(200, 200).getUrl();

const cropped = await cacheFile.from('@blfs/photo.jpg').crop(200, 200, 50, 100).getUrl();
```

### rotate

Rotate counterclockwise by angle in degrees.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').rotate(90).getUrl();
```

### flip

Mirror horizontally or vertically.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').flip('horizontal').getUrl();
```

### grayscale

Convert to grayscale.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').grayscale().getUrl();
```

### blur

Apply gaussian blur.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').blur(10).getUrl();
```

### watermark

Add watermark image.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg')
    .watermark('/path/to/logo.png', 'bottom-right', 10)
    .getUrl();
```

### quality

Set output quality (0-100).

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').quality(75).getUrl();
```

### format

Convert format (jpg, png, webp, etc.). The cached file keeps the extension of the source.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').format('webp').getUrl();
```

### webp / png / jpg

Shortcuts for `format()`.

```typescript
const webp = await cacheFile.from('@blfs/photo.jpg').webp().getUrl();
const png = await cacheFile.from('@blfs/photo.jpg').png().getUrl();
const jpg = await cacheFile.from('@blfs/photo.jpg').jpg().getUrl();
```

### Chaining

```typescript
const url = await cacheFile.from('@blfs/photo.jpg')
    .cover(800, 600)
    .grayscale()
    .quality(85)
    .webp()
    .getUrl();
```

## thumbnail

Generate a thumbnail preview. Behavior depends on file type:

- **Image** (png, jpg, jpeg, gif, webp, avif): resized using `cover()` to the given dimensions
- **SVG**: cached as-is (scales via CSS)
- **Other**: returns the filetype icon from `resources/filetypes/<ext>.png`, `file.png` when the extension has none

Passing a single dimension makes the thumbnail square.

```typescript
const url = await cacheFile.from('@blfs/photo.jpg').thumbnail(200, 200).getUrl();

const square = await cacheFile.from('@blfs/photo.jpg').thumbnail(200).getUrl();

const icon = await cacheFile.from('@blfs/icon.svg').thumbnail(200, 200).getUrl();

const pdf = await cacheFile.from('@blfs/document.pdf').thumbnail(200, 200).getUrl();
```

## SVG methods

### svg

Return SVG content. By default returns inline SVG content. With `inline = false`, returns the cached URL instead.

The `options` object sets HTML attributes on the root `<svg>` tag. Options override existing attributes; other
attributes and child elements are preserved.

```typescript
// Inline SVG (default)
const svgContent = await cacheFile.from('@blfs/icons/check.svg').svg();

// Inline SVG with CSS classes
const withClasses = await cacheFile.from('@blfs/icons/check.svg').svg({
    class: 'w-5 h-5 text-primary-700',
});

// Inline SVG with multiple attributes
const withAttributes = await cacheFile.from('@blfs/icons/check.svg').svg({
    class: 'icon',
    'aria-hidden': 'true',
    width: '24px',
    height: '24px',
});

// Cached URL (no inline)
const url = await cacheFile.from('@blfs/icons/check.svg').svg({}, false);
```

Returns an empty string if the path is empty or the file does not exist.

### svgFile

Shortcut for `svg({}, false)`. Returns the cached SVG URL.

```typescript
const url = await cacheFile.from('@blfs/icons/check.svg').svgFile();
```

## Cache behavior

- Cache files are written to the `cachePath` directory, preserving the relative path structure from the filesystem
- Image files: filename includes a 6-character SHA1 hash of `relativePath + opsHash` to differentiate processing
  variants
- SVG files (via `svg()`/`svgFile()`): filename is the original relative path (no hash, no transformation)
- Cache is checked before processing: if the cached file already exists on disk, it is served directly
- Cache is not invalidated automatically — delete cached files manually or via deployment
