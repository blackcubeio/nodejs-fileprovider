# Installation (standalone)

```bash
npm install @blackcube/nodejs-fileprovider
npm install sharp          # optional: image processing
```

## Configure FileProvider

```typescript
import { FileProvider, FilesystemType } from '@blackcube/nodejs-fileprovider';

const provider = new FileProvider({
    filesystems: {
        '@bltmp': { type: FilesystemType.LOCAL, path: '/path/to/tmp' },
        '@blfs': {
            type: FilesystemType.S3,
            bucket: 'my-bucket',
            key: 'ACCESS_KEY',
            secret: 'SECRET_KEY',
            region: 'eu-west-1',
        },
    },
});
```

The package reads no environment variable: the credentials are read by the application and passed in the options.

## Use it

```typescript
// Write to temporary storage
await provider.write('@bltmp/upload.jpg', content);

// Move to permanent storage (cross-filesystem)
await provider.move('@bltmp/upload.jpg', '@blfs/images/photo.jpg');

// Read with image processing
const thumbnail = await provider.cover(200, 200).read('@blfs/images/photo.jpg');
```

## Configure CacheFile

CacheFile requires a cache directory (writable, served by the web server) and its public URL:

```typescript
import { CacheFile } from '@blackcube/nodejs-fileprovider';

const cacheFile = new CacheFile({
    fileProvider: provider,
    cachePath: '/var/www/public/assets',
    cacheUrl: '/assets',
});
```

The provider and the cache file are built once and kept by the application.
