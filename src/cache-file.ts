/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { phpFloat } from '@blackcube/nodejs-php-compat';
import type { FileProvider } from './file-provider';
import { ImageFormat } from './file-provider.enums';
import { FileProviderError } from './file-provider.errors';
import type { ICacheFileOptions } from './file-provider.interfaces';
import { SvgSerializer } from './svg-serializer';

const HASH_LENGTH = 6;

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif'];

const SVG_EXTENSIONS = ['svg'];

const ICON_EXTENSION = 'png';

const DEFAULT_ICON = 'file';

const CACHE_DIRECTORY_MODE = 0o775;

/**
 * The URL of a file derived from a stored one, written once in the cache folder — the port of
 * `Blackcube\FileProvider\CacheFile`.
 *
 *     const cacheFile = new CacheFile({ fileProvider, cachePath: '/srv/app/public/cache', cacheUrl: '/cache' });
 *     const url = await cacheFile.from('@blfs/contents/12/photo.jpg').cover(200, 300).getUrl();
 *     const preview = await cacheFile.from('@blfs/doc.pdf').thumbnail(200, 200).getUrl();
 *
 * The configured instance is kept by the application; `from` and every image method return a clone. The name of a
 * derived file is the one the PHP gives for the same calls: `<folder>/<name>-<hash>.<extension>`, the hash being
 * the first characters of the SHA-1 of the relative path followed by the tokens of the calls.
 */
export class CacheFile {
    /**
     * The folder of the file type icons, one `<extension>.png` per known type.
     */
    static readonly FILETYPE_ICONS_PATH = fileURLToPath(new URL('./resources/filetypes/', import.meta.url));

    private readonly fileProvider: FileProvider;

    private readonly cachePath: string | null;

    private readonly cacheUrl: string | null;

    private path: string | null = null;

    private tokens = '';

    private processedProvider: FileProvider;

    private thumbnailWidth: number | null = null;

    private thumbnailHeight: number | null = null;

    constructor(options: ICacheFileOptions) {
        this.fileProvider = options.fileProvider;
        this.cachePath = options.cachePath ?? null;
        this.cacheUrl = options.cacheUrl ?? null;
        this.processedProvider = options.fileProvider;
    }

    /**
     * A clone for a stored file, nothing stacked on it.
     */
    from(path: string): this {
        const clone = this.clone();

        clone.path = path;
        clone.tokens = '';
        clone.processedProvider = clone.fileProvider;
        clone.thumbnailWidth = null;
        clone.thumbnailHeight = null;

        return clone;
    }

    scale(width: number | null, height: number | null = null): this {
        return this.withProcessing(this.processedProvider.scale(width, height), `|scale-${width ?? 0}x${height ?? 0}`);
    }

    cover(width: number, height: number): this {
        return this.withProcessing(this.processedProvider.cover(width, height), `|cover-${width}x${height}`);
    }

    pad(width: number, height: number, background = '#000000'): this {
        return this.withProcessing(this.processedProvider.pad(width, height, background), `|pad-${width}x${height}-${background}`);
    }

    crop(width: number, height: number, x: number | null = null, y: number | null = null): this {
        const zone = x === null ? '' : `-${x},${y ?? ''}`;

        return this.withProcessing(this.processedProvider.crop(width, height, x, y), `|crop-${width}x${height}${zone}`);
    }

    rotate(angle: number): this {
        return this.withProcessing(this.processedProvider.rotate(angle), `|rotate-${phpFloat(angle)}`);
    }

    flip(direction = 'horizontal'): this {
        return this.withProcessing(this.processedProvider.flip(direction), `|flip-${direction}`);
    }

    grayscale(): this {
        return this.withProcessing(this.processedProvider.grayscale(), '|grayscale');
    }

    blur(amount = 5): this {
        return this.withProcessing(this.processedProvider.blur(amount), `|blur-${amount}`);
    }

    /**
     * @param image the path of a local file, or its content
     */
    watermark(image: string | Buffer, position = 'bottom-right', padding = 10): this {
        const imageHash = createHash('md5').update(image).digest('hex');

        return this.withProcessing(
            this.processedProvider.watermark(image, position, padding),
            `|watermark-${imageHash}-${position}-${padding}`,
        );
    }

    quality(quality: number): this {
        return this.withProcessing(this.processedProvider.quality(quality), `|quality-${quality}`);
    }

    format(format: string): this {
        return this.withProcessing(this.processedProvider.format(format), `|format-${format}`);
    }

    webp(): this {
        return this.format(ImageFormat.WEBP);
    }

    png(): this {
        return this.format(ImageFormat.PNG);
    }

    jpg(): this {
        return this.format(ImageFormat.JPG);
    }

    /**
     * A preview of the file:
     * - image: covered to the given dimensions, a single dimension makes it square
     * - SVG: cached as it is
     * - other: the icon of its extension, `resources/filetypes/<extension>.png`
     */
    thumbnail(width: number | null, height: number | null = null): this {
        const clone = this.clone();

        clone.thumbnailWidth = width ?? height;
        clone.thumbnailHeight = height ?? width;
        clone.tokens += `|thumbnail-${clone.thumbnailWidth ?? 0}x${clone.thumbnailHeight ?? 0}`;

        return clone;
    }

    /**
     * The content of an SVG, to put inline in a page: the options become attributes of its root. The SVG is cached
     * under its relative path, as it is. Empty without a path or when the stored file does not exist.
     *
     * @param options the attributes to set on the root `<svg>`
     * @param inline `false` for the URL of the cached file instead of its content
     */
    async svg(options: Record<string, string> = {}, inline = true): Promise<string> {
        let svg = '';
        const path = this.path;
        const exists = path !== null && path !== '' ? await this.fileProvider.fileExists(path) : false;

        if (path !== null && exists === true) {
            const [, relativePath] = this.fileProvider.extractPaths(path);
            const cached = await this.cacheFile(relativePath, async () => await this.fileProvider.read(path));

            if (cached !== null && inline === false) {
                svg = cached[1];
            } else if (cached !== null) {
                svg = (await readFile(cached[0])).toString();
                if (Object.keys(options).length > 0 && svg !== '') {
                    svg = new SvgSerializer().withAttributes(svg, options);
                }
            }
        }

        return svg;
    }

    /**
     * The URL of the cached SVG.
     */
    async svgFile(): Promise<string> {
        return await this.svg({}, false);
    }

    /**
     * The URL of the derived file, written in the cache folder when it is not there yet. Empty without a path or
     * when the stored file does not exist.
     */
    async getUrl(): Promise<string> {
        let url = '';
        const path = this.path;
        const exists = path !== null && path !== '' ? await this.fileProvider.fileExists(path) : false;

        if (path !== null && exists === true) {
            const extension = this.isIconThumbnail(path) === true ? ICON_EXTENSION : null;
            const cached = await this.cacheFile(
                this.cacheFilename(path, extension),
                async () => await this.readData(path),
            );

            if (cached !== null) {
                url = cached[1];
            }
        }

        return url;
    }

    /**
     * A copy of this instance.
     */
    protected clone(): this {
        const clone = Object.create(Object.getPrototypeOf(this)) as this;

        Object.assign(clone, this);

        return clone;
    }

    /**
     * A clone that carries one more image call: the provider it is stacked on, its token in the name of the file.
     */
    protected withProcessing(processedProvider: FileProvider, token: string): this {
        const clone = this.clone();

        clone.processedProvider = processedProvider;
        clone.tokens += token;

        return clone;
    }

    /**
     * Write a file in the cache folder when it is not there yet.
     *
     * @param producer the content, asked only when the cache misses
     * @returns `[absolutePath, url]`, `null` when the producer has nothing
     */
    protected async cacheFile(cachedFile: string, producer: () => Promise<Buffer | null>): Promise<[string, string] | null> {
        if (this.cachePath === null) {
            throw new FileProviderError('cachePath is not configured.');
        }
        if (this.cacheUrl === null) {
            throw new FileProviderError('cacheUrl is not configured.');
        }

        let result: [string, string] | null = null;
        const cachePath = `${this.cachePath.replace(/\/+$/, '')}/${cachedFile}`;
        const cacheUrl = `${this.cacheUrl.replace(/\/+$/, '')}/${cachedFile}`;

        await mkdir(posix.dirname(cachePath), { recursive: true, mode: CACHE_DIRECTORY_MODE });

        let isAvailable = await this.isLocalFile(cachePath);
        if (isAvailable === false) {
            const data = await producer();
            if (data !== null) {
                await writeFile(cachePath, data);
                isAvailable = true;
            }
        }

        if (isAvailable === true) {
            result = [cachePath, cacheUrl];
        }

        return result;
    }

    protected async isLocalFile(path: string): Promise<boolean> {
        let isLocalFile = true;

        try {
            await access(path);
        } catch {
            isLocalFile = false;
        }

        return isLocalFile;
    }

    protected async readData(path: string): Promise<Buffer | null> {
        let data: Buffer | null;

        if (this.thumbnailWidth !== null || this.thumbnailHeight !== null) {
            data = await this.readThumbnailData(path);
        } else {
            data = await this.processedProvider.read(path);
        }

        return data;
    }

    protected async readThumbnailData(path: string): Promise<Buffer | null> {
        const extension = this.pathExtension(path);
        let data: Buffer | null = null;

        if (SVG_EXTENSIONS.includes(extension) === true) {
            data = await this.fileProvider.read(path);
        } else if (IMAGE_EXTENSIONS.includes(extension) === true) {
            data = await this.processedProvider
                .cover(this.thumbnailWidth ?? 0, this.thumbnailHeight ?? 0)
                .read(path);
        } else {
            const iconPath = await this.extensionIcon(extension);
            if (iconPath !== null) {
                data = await readFile(iconPath);
            }
        }

        return data;
    }

    /**
     * The icon of an extension, the generic one when the extension has none.
     */
    protected async extensionIcon(extension: string): Promise<string | null> {
        let iconPath: string | null = `${CacheFile.FILETYPE_ICONS_PATH}${extension}.${ICON_EXTENSION}`;
        const hasIcon = extension !== '' ? await this.isLocalFile(iconPath) : false;

        if (hasIcon === false) {
            const fallback = `${CacheFile.FILETYPE_ICONS_PATH}${DEFAULT_ICON}.${ICON_EXTENSION}`;
            const hasFallback = await this.isLocalFile(fallback);
            iconPath = hasFallback === true ? fallback : null;
        }

        return iconPath;
    }

    /**
     * Whether the thumbnail asked is an icon: a file that is neither an image nor an SVG.
     */
    protected isIconThumbnail(path: string): boolean {
        let isIcon = false;

        if (this.thumbnailWidth !== null || this.thumbnailHeight !== null) {
            const extension = this.pathExtension(path);
            isIcon = IMAGE_EXTENSIONS.includes(extension) === false && SVG_EXTENSIONS.includes(extension) === false;
        }

        return isIcon;
    }

    /**
     * The name of the derived file: `<folder>/<name>-<hash>.<extension>`, the hash being the first characters of
     * `sha1(relativePath + tokens)`.
     */
    protected cacheFilename(path: string, extensionOverride: string | null = null): string {
        const [, relativePath] = this.fileProvider.extractPaths(path);
        const hash = createHash('sha1').update(`${relativePath}${this.tokens}`).digest('hex').slice(0, HASH_LENGTH);
        const dirname = posix.dirname(relativePath);
        const basename = posix.basename(relativePath);
        const dotPosition = basename.lastIndexOf('.');
        const filename = dotPosition === -1 ? basename : basename.slice(0, dotPosition);
        const extension = extensionOverride ?? (dotPosition === -1 ? '' : basename.slice(dotPosition + 1));
        const directory = dirname !== '.' && dirname !== '' ? `${dirname}/` : '';
        const extensionSuffix = extension !== '' ? `.${extension}` : '';

        return `${directory}${filename}-${hash}${extensionSuffix}`;
    }

    /**
     * The extension of a path, in lower case, empty when it has none.
     */
    protected pathExtension(path: string): string {
        const basename = posix.basename(path);
        const dotPosition = basename.lastIndexOf('.');

        return dotPosition === -1 ? '' : basename.slice(dotPosition + 1).toLowerCase();
    }
}
