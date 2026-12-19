# fileprovider — Extension

## Extension points

| Where | Member | Use |
|---|---|---|
| `FileProvider` | `addFilesystem(alias, filesystem: FileStorage)` | another backend: any `FileStorage` of `@flystorage/file-storage`, built with the adapter and the options the application wants |
| | `protected createFilesystem(config: IFilesystemConfig): FileStorage` (`src/file-provider.ts:644-670`) | another `type` in the `filesystems` option, in a subclass |
| | `protected pathFilesystem(path)`, `extractPaths(path)` | another routing |
| | `protected transfer(…)`, `transferMimeType(…)`, `contentMimeType(…)` | what a move between two filesystems carries |
| | `protected processStream(stream, mimeType)`, `contentsMimeType(path, contents)`, `extensionMimeType(path)`, `hasProcessing()` | when and on what the image chain runs |
| | `protected clone()`, `withOperation(operation)` | a fluent method of the application: return a clone |
| `CacheFile` | `protected cacheFilename(path, extensionOverride = null)` | another cached name — the URLs then differ from the PHP ones |
| | `protected cacheFile(cachedFile, producer)`, `isLocalFile(path)` | where and when the derived file is written |
| | `protected readData(path)`, `readThumbnailData(path)`, `extensionIcon(extension)`, `isIconThumbnail(path)` | what a thumbnail is made of |
| | `static FILETYPE_ICONS_PATH` | the folder of the icons |

## Another backend

```typescript
import { FileStorage } from '@flystorage/file-storage';

provider.addFilesystem('@archive', new FileStorage(adapter));
await provider.copy('@blfs/contents/12/photo.jpg', '@archive/2026/photo.jpg');
```

Everything the provider does goes through the `FileStorage` interface: once registered, the alias has every operation, moves and copies with the other filesystems included.

## A fluent method

```typescript
class SiteFileProvider extends FileProvider {
    card(): this {
        return this.cover(600, 400).quality(80).format('webp');
    }
}
```

`CacheFile` holds the provider it was given and stacks on it by the public image methods only: a method added to a subclass of the provider is not reachable through `CacheFile` unless `CacheFile` is extended too.

## Not extensible

| Element | Reason |
|---|---|
| the image driver | `ImageProcessor` is created inside the `FileProvider` constructor and is `sharp` or nothing; `imageDriver` takes no other name |
| the set of operations | `ImageOperation` is an enum and `ImageProcessor` applies it in a private method: no new operation without changing the package |
| the processed MIME types and the refused formats | module constants (`src/image-processor.ts:17-22`) |
| `CacheFile` state | `fileProvider`, `cachePath`, `cacheUrl`, `path`, `tokens` are `private`: a subclass reaches them through the methods above |
| cache invalidation | none in the package |
| `SvgSerializer` | not exported |
