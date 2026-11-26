/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { Readable } from 'node:stream';
import { S3Client } from '@aws-sdk/client-s3';
import type { S3ClientConfig } from '@aws-sdk/client-s3';
import { AwsS3StorageAdapter } from '@flystorage/aws-s3';
import { FileStorage, Visibility as StorageVisibility } from '@flystorage/file-storage';
import type {
    CopyFileOptions,
    CreateDirectoryOptions,
    MoveFileOptions,
    StatEntry,
    StorageAdapter,
    WriteOptions,
} from '@flystorage/file-storage';
import { LocalStorageAdapter, PortableUnixVisibilityConversion } from '@flystorage/local-fs';
import { FileProviderAlias, FilesystemType, ImageOperation, MediaType, Visibility } from './file-provider.enums';
import { FileProviderError } from './file-provider.errors';
import type {
    IFileProviderOptions,
    IFilesystemConfig,
    IImageOperation,
    IListEntry,
    IS3FilesystemConfig,
} from './file-provider.interfaces';
import { ImageProcessor } from './image-processor';

/**
 * The MIME type an extension tells when the content tells nothing, for the image processing.
 */
const EXTENSION_MIME_TYPES: Record<string, string> = {
    jpg: MediaType.JPEG,
    jpeg: MediaType.JPEG,
    png: MediaType.PNG,
    gif: MediaType.GIF,
    webp: MediaType.WEBP,
    avif: MediaType.AVIF,
    svg: MediaType.SVG,
};

/**
 * Several filesystems under aliases — the port of `Blackcube\FileProvider\FileProvider`. A path carries its alias as a
 * prefix (`@blfs/contents/12/photo.jpg`, `@bltmp/upload.jpg`) and the operation goes to the filesystem that serves
 * it; a path without a known alias goes to the default filesystem.
 *
 * Where the PHP wraps League Flysystem, this port wraps Flystorage. Two types of filesystem: `local` and `s3`.
 *
 * The image methods (`scale`, `cover`, `quality`…) each return a clone that carries one more operation; the stack is
 * applied by `read`, `readStream`, `write` and `writeStream` when the file is an image the processing takes.
 */
export class FileProvider {
    private filesystems = new Map<string, FileStorage>();

    private readonly defaultAlias: string;

    private readonly tempAlias: string;

    private readonly imageProcessor: ImageProcessor;

    private operations: IImageOperation[] = [];

    private outputQuality: number | null = null;

    private outputFormat: string | null = null;

    constructor(options: IFileProviderOptions) {
        this.defaultAlias = options.defaultAlias ?? FileProviderAlias.FS;
        this.tempAlias = options.tempAlias ?? FileProviderAlias.TMP;
        this.imageProcessor = new ImageProcessor(options.imageDriver ?? null);

        for (const [alias, config] of Object.entries(options.filesystems)) {
            this.addFilesystem(alias, this.createFilesystem(config));
        }
    }

    /**
     * Register a filesystem under an alias.
     */
    addFilesystem(alias: string, filesystem: FileStorage): this {
        this.filesystems.set(alias, filesystem);

        return this;
    }

    /**
     * The filesystem registered under an alias.
     */
    getFilesystem(alias: string): FileStorage {
        const filesystem = this.filesystems.get(alias);

        if (filesystem === undefined) {
            throw new FileProviderError(`Unknown filesystem alias: ${alias}`);
        }

        return filesystem;
    }

    hasFilesystem(alias: string): boolean {
        return this.filesystems.has(alias);
    }

    /**
     * The alias a file is stored under when its path names none.
     */
    getDefaultAlias(): string {
        return this.defaultAlias;
    }

    /**
     * The alias of the temporary filesystem: where an upload lands.
     */
    getTempAlias(): string {
        return this.tempAlias;
    }

    /**
     * The registered aliases, in their order of registration.
     *
     * @param withTmp include the temporary alias
     */
    getAliases(withTmp = true): string[] {
        return [...this.filesystems.keys()].filter((alias) => withTmp === true || alias !== this.tempAlias);
    }

    /**
     * The path cut in `[alias, relativePath]`: the first registered alias the path belongs to, the default alias and
     * the untouched path when it belongs to none.
     */
    extractPaths(path: string): [string, string] {
        let paths: [string, string] | null = null;

        for (const alias of this.filesystems.keys()) {
            if (paths === null && path.startsWith(`${alias}/`) === true) {
                paths = [alias, path.slice(alias.length + 1)];
            } else if (paths === null && path === alias) {
                paths = [alias, ''];
            }
        }

        if (paths === null) {
            paths = [this.defaultAlias, path];
        }

        return paths;
    }

    /**
     * Whether the path carries a registered alias.
     */
    canHandle(path: string): boolean {
        let canHandle = false;

        for (const alias of this.filesystems.keys()) {
            if (path.startsWith(`${alias}/`) === true || path === alias) {
                canHandle = true;
            }
        }

        return canHandle;
    }

    isTempPath(path: string): boolean {
        return path.startsWith(`${this.tempAlias}/`);
    }

    /**
     * Resize to fit in the box, proportions kept; one side alone is enough.
     */
    scale(width: number | null, height: number | null = null): this {
        return this.withOperation({ operation: ImageOperation.SCALE, width, height });
    }

    /**
     * Resize to fill the box, the overflow cut around the centre.
     */
    cover(width: number, height: number): this {
        return this.withOperation({ operation: ImageOperation.COVER, width, height });
    }

    /**
     * Resize to fit in the box and fill the rest with the background.
     */
    pad(width: number, height: number, background = '#000000'): this {
        return this.withOperation({ operation: ImageOperation.PAD, width, height, background });
    }

    /**
     * Lay a mark over the image.
     *
     * @param image the path of a local file, or its content
     */
    watermark(image: string | Buffer, position = 'bottom-right', padding = 10): this {
        return this.withOperation({ operation: ImageOperation.WATERMARK, image, position, padding });
    }

    /**
     * Without `x`, a cover; with `x`, the zone at `(x, y)`.
     */
    crop(width: number, height: number, x: number | null = null, y: number | null = null): this {
        return this.withOperation({ operation: ImageOperation.CROP, width, height, x, y });
    }

    /**
     * Rotate counter-clockwise, in degrees.
     */
    rotate(angle: number): this {
        return this.withOperation({ operation: ImageOperation.ROTATE, angle });
    }

    /**
     * `horizontal` mirrors left and right; any other value mirrors top and bottom.
     */
    flip(direction = 'horizontal'): this {
        return this.withOperation({ operation: ImageOperation.FLIP, direction });
    }

    /**
     * The quality of the encoding; the first call wins.
     */
    quality(quality: number): this {
        const clone = this.clone();
        clone.outputQuality ??= quality;

        return clone;
    }

    /**
     * The output format; the first call wins.
     */
    format(format: string): this {
        const clone = this.clone();
        clone.outputFormat ??= format;

        return clone;
    }

    grayscale(): this {
        return this.withOperation({ operation: ImageOperation.GRAYSCALE });
    }

    blur(amount = 5): this {
        return this.withOperation({ operation: ImageOperation.BLUR, amount });
    }

    async fileExists(path: string): Promise<boolean> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        return await filesystem.fileExists(relativePath);
    }

    async directoryExists(path: string): Promise<boolean> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        return await filesystem.directoryExists(relativePath);
    }

    /**
     * Whether the path is a file or a directory.
     */
    async has(path: string): Promise<boolean> {
        const [filesystem, relativePath] = this.pathFilesystem(path);
        let has = await filesystem.fileExists(relativePath);

        if (has === false) {
            has = await filesystem.directoryExists(relativePath);
        }

        return has;
    }

    /**
     * The whole content of a file. A directory reads as an empty content, as in the PHP.
     */
    async read(path: string): Promise<Buffer> {
        const [filesystem, relativePath] = this.pathFilesystem(path);
        let contents: Buffer;

        try {
            contents = await filesystem.readToBuffer(relativePath);
        } catch (error: unknown) {
            const isDirectory = await filesystem.directoryExists(relativePath);
            if (isDirectory === false) {
                throw error;
            }
            contents = Buffer.alloc(0);
        }

        if (this.hasProcessing() === true) {
            const mimeType = await this.contentsMimeType(path, contents);
            contents = await this.imageProcessor.process(contents, mimeType, this.operations, this.outputQuality, this.outputFormat);
        }

        return contents;
    }

    /**
     * The content of a file as a stream: the caller closes it.
     */
    async readStream(path: string): Promise<Readable> {
        const [filesystem, relativePath] = this.pathFilesystem(path);
        let stream = await filesystem.read(relativePath);

        if (this.hasProcessing() === true) {
            const mimeType = await this.transferMimeType(filesystem, relativePath);
            stream = await this.processStream(stream, mimeType);
        }

        return stream;
    }

    /**
     * Write a file: the parent directories are created, an existing file is replaced.
     */
    async write(path: string, contents: string | Uint8Array, config: WriteOptions = {}): Promise<void> {
        let body: string | Buffer = typeof contents === 'string' ? contents : Buffer.from(contents);

        if (this.hasProcessing() === true) {
            const buffer = Buffer.from(body);
            const mimeType = await this.contentsMimeType(path, buffer);
            body = await this.imageProcessor.process(buffer, mimeType, this.operations, this.outputQuality, this.outputFormat);
        }

        const [filesystem, relativePath] = this.pathFilesystem(path);

        await filesystem.write(relativePath, body, config);
    }

    /**
     * Write a file from a stream. With image operations stacked, the type of the image is told by the extension of
     * the path alone.
     */
    async writeStream(path: string, stream: Readable, config: WriteOptions = {}): Promise<void> {
        let body = stream;

        if (this.hasProcessing() === true) {
            body = await this.processStream(stream, this.extensionMimeType(path));
        }

        const [filesystem, relativePath] = this.pathFilesystem(path);

        await filesystem.write(relativePath, body, config);
    }

    /**
     * Delete a file; a missing file is not an error.
     */
    async delete(path: string): Promise<void> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        await filesystem.deleteFile(relativePath);
    }

    /**
     * Delete a directory and everything in it; a path that is a file is left untouched.
     */
    async deleteDirectory(path: string): Promise<void> {
        const [filesystem, relativePath] = this.pathFilesystem(path);
        const isFile = await filesystem.fileExists(relativePath);

        if (isFile === false) {
            await filesystem.deleteDirectory(relativePath);
        }
    }

    async createDirectory(path: string, config: CreateDirectoryOptions = {}): Promise<void> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        await filesystem.createDirectory(relativePath, config);
    }

    /**
     * Move a file, from one filesystem to another included: copied by stream, then deleted at the source. Not atomic
     * between two filesystems.
     */
    async move(source: string, destination: string, config: MoveFileOptions = {}): Promise<void> {
        const [sourceFilesystem, sourcePath] = this.pathFilesystem(source);
        const [destinationFilesystem, destinationPath] = this.pathFilesystem(destination);

        if (sourceFilesystem === destinationFilesystem) {
            await sourceFilesystem.moveFile(sourcePath, destinationPath, config);
        } else {
            await this.transfer(sourceFilesystem, sourcePath, destinationFilesystem, destinationPath, config);
            await sourceFilesystem.deleteFile(sourcePath);
        }
    }

    /**
     * Copy a file, from one filesystem to another included.
     */
    async copy(source: string, destination: string, config: CopyFileOptions = {}): Promise<void> {
        const [sourceFilesystem, sourcePath] = this.pathFilesystem(source);
        const [destinationFilesystem, destinationPath] = this.pathFilesystem(destination);

        if (sourceFilesystem === destinationFilesystem) {
            await sourceFilesystem.copyFile(sourcePath, destinationPath, config);
        } else {
            await this.transfer(sourceFilesystem, sourcePath, destinationFilesystem, destinationPath, config);
        }
    }

    /**
     * The MIME type of a file: told by its content first, by its extension when the content tells nothing.
     */
    async mimeType(path: string): Promise<string> {
        const [filesystem, relativePath] = this.pathFilesystem(path);
        let mimeType = await this.contentMimeType(filesystem, relativePath);

        if (mimeType === null) {
            mimeType = await filesystem.mimeType(relativePath);
        }

        return mimeType;
    }

    async fileSize(path: string): Promise<number> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        return await filesystem.fileSize(relativePath);
    }

    /**
     * The last modification of a file, in whole seconds.
     */
    async lastModified(path: string): Promise<number> {
        const [filesystem, relativePath] = this.pathFilesystem(path);
        const lastModifiedMs = await filesystem.lastModified(relativePath);

        return Math.floor(lastModifiedMs / 1000);
    }

    async visibility(path: string): Promise<string> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        return await filesystem.visibility(relativePath);
    }

    async setVisibility(path: string, visibility: string): Promise<void> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        await filesystem.changeVisibility(relativePath, visibility);
    }

    /**
     * The entries of a directory; a missing directory or a file lists nothing.
     */
    async listContents(path: string, recursive = false): Promise<IListEntry[]> {
        const [filesystem, relativePath] = this.pathFilesystem(path);
        const isDirectory = await filesystem.directoryExists(relativePath);
        let entries: IListEntry[] = [];

        if (isDirectory === true) {
            const listed = await filesystem.list(relativePath, { deep: recursive }).toArray();
            entries = await Promise.all(listed.map((entry) => this.listEntry(filesystem, entry)));
        }

        return entries;
    }

    /**
     * An entry of a listing with its size, date and visibility: a filesystem that lists the paths alone is asked for
     * the rest, entry by entry.
     */
    protected async listEntry(filesystem: FileStorage, listed: StatEntry): Promise<IListEntry> {
        const stat = listed.lastModifiedMs === undefined ? await filesystem.stat(listed.path) : listed;
        const entry: IListEntry = {
            type: listed.type,
            path: listed.path,
        };

        if (stat.isFile === true && stat.size !== undefined) {
            entry.size = stat.size;
        }
        if (stat.lastModifiedMs !== undefined) {
            entry.lastModified = Math.floor(stat.lastModifiedMs / 1000);
        }
        if (stat.visibility === Visibility.PUBLIC || stat.visibility === Visibility.PRIVATE) {
            entry.visibility = stat.visibility;
        }

        return entry;
    }

    /**
     * From one filesystem to another: read as a stream on one side, written on the other with the MIME type read at
     * the source. The stream is closed in every case. A missing source raises before anything is written.
     */
    protected async transfer(
        source: FileStorage,
        sourcePath: string,
        destination: FileStorage,
        destinationPath: string,
        config: WriteOptions,
    ): Promise<void> {
        const sourceExists = await source.fileExists(sourcePath);

        if (sourceExists === false) {
            throw new FileProviderError(`Unable to read file from location: ${sourcePath}.`);
        }

        const mimeType = await this.transferMimeType(source, sourcePath);
        const stream = await source.read(sourcePath);

        try {
            await destination.write(destinationPath, stream, { ...config, mimeType });
        } finally {
            stream.destroy();
        }
    }

    /**
     * The MIME type a transfer carries: the one of the source, the generic type when nothing tells it.
     */
    protected async transferMimeType(filesystem: FileStorage, relativePath: string): Promise<string> {
        let mimeType: string = MediaType.OCTET_STREAM;

        try {
            const detected = await this.contentMimeType(filesystem, relativePath);
            mimeType = detected === null ? await filesystem.mimeType(relativePath) : detected;
        } catch {
            mimeType = MediaType.OCTET_STREAM;
        }

        return mimeType;
    }

    /**
     * The MIME type the first bytes of a file tell, `null` when they tell nothing.
     */
    protected async contentMimeType(filesystem: FileStorage, relativePath: string): Promise<string | null> {
        const { fileTypeFromStream } = await import('file-type/node');
        const stream = await filesystem.read(relativePath);
        let mimeType: string | null = null;

        try {
            const fileType = await fileTypeFromStream(stream);
            if (fileType !== undefined) {
                mimeType = fileType.mime;
            }
        } finally {
            stream.destroy();
        }

        return mimeType;
    }

    /**
     * A copy of this provider: same filesystems, same stack, each one free to grow on its side.
     */
    protected clone(): this {
        const clone = Object.create(Object.getPrototypeOf(this)) as this;

        Object.assign(clone, this);
        clone.filesystems = new Map(this.filesystems);
        clone.operations = [...this.operations];

        return clone;
    }

    /**
     * A clone with one more image operation on its stack.
     */
    protected withOperation(operation: IImageOperation): this {
        const clone = this.clone();
        clone.operations.push(operation);

        return clone;
    }

    /**
     * Whether an operation, a quality or a format is stacked on this instance.
     */
    protected hasProcessing(): boolean {
        return this.operations.length > 0 || this.outputQuality !== null || this.outputFormat !== null;
    }

    /**
     * The stream of an image, processed: read whole, processed, served again as a stream. A stream that is not a
     * processable image is returned untouched, unread.
     */
    protected async processStream(stream: Readable, mimeType: string): Promise<Readable> {
        let processed = stream;
        const isProcessable = await this.imageProcessor.isProcessable(mimeType);

        if (isProcessable === true) {
            const chunks: Buffer[] = [];

            try {
                for await (const chunk of stream) {
                    chunks.push(Buffer.isBuffer(chunk) === true ? chunk : Buffer.from(chunk));
                }
            } finally {
                stream.destroy();
            }

            const contents = await this.imageProcessor.process(
                Buffer.concat(chunks),
                mimeType,
                this.operations,
                this.outputQuality,
                this.outputFormat,
            );
            processed = Readable.from([contents]);
        }

        return processed;
    }

    /**
     * The MIME type of a content in hand: told by its first bytes, by the extension of its path otherwise.
     */
    protected async contentsMimeType(path: string, contents: Buffer): Promise<string> {
        const { fileTypeFromBuffer } = await import('file-type/node');
        const fileType = await fileTypeFromBuffer(contents);

        return fileType === undefined ? this.extensionMimeType(path) : fileType.mime;
    }

    /**
     * The MIME type the extension of a path tells: the image types, the generic type for the rest.
     */
    protected extensionMimeType(path: string): string {
        const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();

        return EXTENSION_MIME_TYPES[extension] ?? MediaType.OCTET_STREAM;
    }

    /**
     * The filesystem that serves a path, and the path relative to its root.
     */
    protected pathFilesystem(path: string): [FileStorage, string] {
        if (this.filesystems.size === 0) {
            throw new FileProviderError('No filesystems configured.');
        }

        const [alias, relativePath] = this.extractPaths(path);

        return [this.getFilesystem(alias), relativePath];
    }

    /**
     * A filesystem from its configuration: a type, an adapter.
     */
    protected createFilesystem(config: IFilesystemConfig): FileStorage {
        let adapter: StorageAdapter;

        if (config.type === FilesystemType.LOCAL) {
            adapter = new LocalStorageAdapter(
                config.path,
                {},
                new PortableUnixVisibilityConversion(0o644, 0o600, 0o755, 0o700, StorageVisibility.PRIVATE),
            );
        } else if (config.type === FilesystemType.S3) {
            adapter = new AwsS3StorageAdapter(this.createS3Client(config), {
                bucket: config.bucket,
                prefix: config.prefix ?? '',
            });
        } else {
            throw new FileProviderError(`Unknown filesystem type: ${String((config as { type: unknown }).type)}`);
        }

        return new FileStorage(adapter, undefined, {
            visibility: {
                directoryVisibility: Visibility.PRIVATE,
            },
        });
    }

    protected createS3Client(config: IS3FilesystemConfig): S3Client {
        const clientConfig: S3ClientConfig = {
            forcePathStyle: config.pathStyleEndpoint ?? false,
        };

        if (config.region !== undefined) {
            clientConfig.region = config.region;
        }
        if (config.endpoint !== undefined && config.endpoint !== '') {
            clientConfig.endpoint = config.endpoint;
        }
        if (config.key !== undefined && config.secret !== undefined) {
            clientConfig.credentials = {
                accessKeyId: config.key,
                secretAccessKey: config.secret,
            };
        }

        return new S3Client(clientConfig);
    }
}
