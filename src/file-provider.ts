/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { Readable } from 'node:stream';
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
import { FileProviderAlias, FilesystemType, MediaType, Visibility } from './file-provider.enums';
import { FileProviderError } from './file-provider.errors';
import type { IFileProviderOptions, IFilesystemConfig, IListEntry, IS3FilesystemConfig } from './file-provider.interfaces';

/**
 * Several filesystems under aliases — the port of `Blackcube\FileProvider\FileProvider`. A path carries its alias as a
 * prefix (`@blfs/contents/12/photo.jpg`, `@bltmp/upload.jpg`) and the operation goes to the filesystem that serves
 * it; a path without a known alias goes to the default filesystem.
 *
 * Where the PHP wraps League Flysystem, this port wraps Flystorage. Two types of filesystem: `local` and `s3`.
 */
export class FileProvider {
    private readonly filesystems = new Map<string, FileStorage>();

    private readonly defaultAlias: string;

    private readonly tempAlias: string;

    constructor(options: IFileProviderOptions) {
        this.defaultAlias = options.defaultAlias ?? FileProviderAlias.FS;
        this.tempAlias = options.tempAlias ?? FileProviderAlias.TMP;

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

        return contents;
    }

    /**
     * The content of a file as a stream: the caller closes it.
     */
    async readStream(path: string): Promise<Readable> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        return await filesystem.read(relativePath);
    }

    /**
     * Write a file: the parent directories are created, an existing file is replaced.
     */
    async write(path: string, contents: string | Uint8Array, config: WriteOptions = {}): Promise<void> {
        const [filesystem, relativePath] = this.pathFilesystem(path);
        const body = typeof contents === 'string' ? contents : Buffer.from(contents);

        await filesystem.write(relativePath, body, config);
    }

    async writeStream(path: string, stream: Readable, config: WriteOptions = {}): Promise<void> {
        const [filesystem, relativePath] = this.pathFilesystem(path);

        await filesystem.write(relativePath, stream, config);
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
