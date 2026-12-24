/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { FileStorage, FlystorageError } from '@flystorage/file-storage';
import { FileProvider } from '../src/file-provider';
import { FileProviderError } from '../src/file-provider.errors';
import { PathTraversalDetected } from '../src/index';
import { contentsOf, FilesystemHelper, streamOf } from './support/filesystem-helper';

/**
 * The port of `tests/Provider/FileProviderCest.php`: one case per method of the Cest, same name.
 */
describe('FileProviderCest', () => {
    let helper: FilesystemHelper;
    let provider: FileProvider;

    beforeEach(async () => {
        helper = new FilesystemHelper();
        provider = new FileProvider({
            filesystems: {
                '@bltmp': await helper.localConfig('tmp'),
                '@blfs': await helper.localConfig('storage'),
            },
        });
    });

    afterEach(async () => {
        await helper.cleanupLocal();
    });

    it('testResolvePath', () => {
        expect(provider.extractPaths('@bltmp/file.txt')).toEqual(['@bltmp', 'file.txt']);
        expect(provider.extractPaths('@blfs/dir/file.txt')).toEqual(['@blfs', 'dir/file.txt']);
        expect(provider.extractPaths('some/path.txt')).toEqual(['@blfs', 'some/path.txt']);
    });

    it('testWriteAndReadWithAlias', async () => {
        await provider.write('@bltmp/upload.txt', 'tmp content');
        await provider.write('@blfs/stored.txt', 'storage content');

        expect(await provider.fileExists('@bltmp/upload.txt')).toBe(true);
        expect(await provider.fileExists('@blfs/stored.txt')).toBe(true);
        expect((await provider.read('@bltmp/upload.txt')).toString()).toBe('tmp content');
        expect((await provider.read('@blfs/stored.txt')).toString()).toBe('storage content');
    });

    it('testMoveAcrossFilesystems', async () => {
        await provider.write('@bltmp/to-move.txt', 'moving content');
        expect(await provider.fileExists('@bltmp/to-move.txt')).toBe(true);

        await provider.move('@bltmp/to-move.txt', '@blfs/moved.txt');

        expect(await provider.fileExists('@bltmp/to-move.txt')).toBe(false);
        expect(await provider.fileExists('@blfs/moved.txt')).toBe(true);
        expect((await provider.read('@blfs/moved.txt')).toString()).toBe('moving content');
    });

    it('testCopyAcrossFilesystems', async () => {
        await provider.write('@bltmp/to-copy.txt', 'copy content');

        await provider.copy('@bltmp/to-copy.txt', '@blfs/copied.txt');

        expect(await provider.fileExists('@bltmp/to-copy.txt')).toBe(true);
        expect(await provider.fileExists('@blfs/copied.txt')).toBe(true);
        expect((await provider.read('@blfs/copied.txt')).toString()).toBe('copy content');
    });

    it('testMoveSameFilesystem', async () => {
        await provider.write('@blfs/original.txt', 'content');
        await provider.move('@blfs/original.txt', '@blfs/renamed.txt');

        expect(await provider.fileExists('@blfs/original.txt')).toBe(false);
        expect(await provider.fileExists('@blfs/renamed.txt')).toBe(true);
    });

    it('testAddFilesystem', async () => {
        const custom = await helper.createLocalProvider('custom');
        provider.addFilesystem('@custom', custom.getFilesystem('@blfs'));

        expect(provider.hasFilesystem('@custom')).toBe(true);
        expect(provider.getAliases()).toContain('@custom');
    });

    it('testGetFilesystem', () => {
        expect(provider.getFilesystem('@bltmp')).toBeInstanceOf(FileStorage);
    });

    it('testUnknownFilesystemThrowsException', () => {
        expect(() => provider.getFilesystem('@unknown')).toThrow(FileProviderError);
        expect(() => provider.getFilesystem('@unknown')).toThrow('Unknown filesystem alias: @unknown');
    });

    it('testCanHandle', () => {
        expect(provider.canHandle('@bltmp/file.txt')).toBe(true);
        expect(provider.canHandle('@blfs/file.txt')).toBe(true);
        expect(provider.canHandle('default/path.txt')).toBe(false);
    });

    it('testCanHandleWithUnknownPrefix', () => {
        const single = new FileProvider({ filesystems: {} });
        single.addFilesystem('@blfs', provider.getFilesystem('@blfs'));

        expect(single.canHandle('@blfs/image.jpg')).toBe(true);
        expect(single.canHandle('@unknown/file.jpg')).toBe(false);
    });

    it('testDeleteWithAlias', async () => {
        await provider.write('@bltmp/to-delete.txt', 'content');
        expect(await provider.fileExists('@bltmp/to-delete.txt')).toBe(true);

        await provider.delete('@bltmp/to-delete.txt');
        expect(await provider.fileExists('@bltmp/to-delete.txt')).toBe(false);
    });

    it('testCreateDirectoryAndWriteFileWithAlias', async () => {
        await provider.write('@blfs/new-dir/file.txt', 'content');
        expect(await provider.directoryExists('@blfs/new-dir')).toBe(true);
        expect(await provider.fileExists('@blfs/new-dir/file.txt')).toBe(true);

        await provider.delete('@blfs/new-dir/file.txt');
        expect(await provider.fileExists('@blfs/new-dir/file.txt')).toBe(false);
    });

    it('testMetadataWithAlias', async () => {
        const content = 'Test content';
        await provider.write('@blfs/meta.txt', content);

        expect(await provider.fileSize('@blfs/meta.txt')).toBe(content.length);
        expect(Number.isInteger(await provider.lastModified('@blfs/meta.txt'))).toBe(true);
        expect(await provider.mimeType('@blfs/meta.txt')).toContain('text');
    });

    it('testListContentsWithAlias', async () => {
        await provider.write('@blfs/file1.txt', 'content1');
        await provider.write('@blfs/file2.txt', 'content2');

        const contents = await provider.listContents('@blfs');
        expect(contents).toHaveLength(2);
    });

    it('testDefaultAliasUsedForNonPrefixedPaths', async () => {
        await provider.write('no-prefix.txt', 'default content');

        expect(await provider.fileExists('@blfs/no-prefix.txt')).toBe(true);
        expect(await provider.fileExists('no-prefix.txt')).toBe(true);
        expect((await provider.read('no-prefix.txt')).toString()).toBe('default content');
    });

    it('testHasWithAlias', async () => {
        expect(await provider.has('@bltmp/nonexistent.txt')).toBe(false);
        expect(await provider.has('@blfs/nonexistent.txt')).toBe(false);

        await provider.write('@bltmp/has-test.txt', 'tmp content');
        await provider.write('@blfs/has-test.txt', 'storage content');

        expect(await provider.has('@bltmp/has-test.txt')).toBe(true);
        expect(await provider.has('@blfs/has-test.txt')).toBe(true);

        await provider.createDirectory('@blfs/has-dir');
        expect(await provider.has('@blfs/has-dir')).toBe(true);
    });

    it('testReadStreamWithAlias', async () => {
        const content = 'Stream content for testing';
        await provider.write('@bltmp/stream-read.txt', content);
        await provider.write('@blfs/stream-read.txt', content);

        const tmpStream = await provider.readStream('@bltmp/stream-read.txt');
        expect((await contentsOf(tmpStream)).toString()).toBe(content);

        const storageStream = await provider.readStream('@blfs/stream-read.txt');
        expect((await contentsOf(storageStream)).toString()).toBe(content);
    });

    it('testWriteStreamWithAlias', async () => {
        const content = 'Stream write content';

        await provider.writeStream('@bltmp/stream-write.txt', streamOf(content));

        expect(await provider.fileExists('@bltmp/stream-write.txt')).toBe(true);
        expect((await provider.read('@bltmp/stream-write.txt')).toString()).toBe(content);

        await provider.writeStream('@blfs/stream-write.txt', streamOf(content));

        expect(await provider.fileExists('@blfs/stream-write.txt')).toBe(true);
        expect((await provider.read('@blfs/stream-write.txt')).toString()).toBe(content);
    });

    it('testDeleteDirectoryWithAlias', async () => {
        await provider.write('@bltmp/delete-dir/file1.txt', 'content1');
        await provider.write('@bltmp/delete-dir/file2.txt', 'content2');
        await provider.write('@blfs/delete-dir/file1.txt', 'content1');

        expect(await provider.directoryExists('@bltmp/delete-dir')).toBe(true);
        expect(await provider.directoryExists('@blfs/delete-dir')).toBe(true);

        await provider.deleteDirectory('@bltmp/delete-dir');
        await provider.deleteDirectory('@blfs/delete-dir');

        expect(await provider.directoryExists('@bltmp/delete-dir')).toBe(false);
        expect(await provider.directoryExists('@blfs/delete-dir')).toBe(false);
    });

    it('testCreateDirectoryWithAlias', async () => {
        await provider.createDirectory('@bltmp/explicit-dir');
        await provider.createDirectory('@blfs/explicit-dir');
        await provider.createDirectory('@blfs/nested/deep/dir');

        expect(await provider.directoryExists('@bltmp/explicit-dir')).toBe(true);
        expect(await provider.directoryExists('@blfs/explicit-dir')).toBe(true);
        expect(await provider.directoryExists('@blfs/nested/deep/dir')).toBe(true);
        expect(await provider.directoryExists('@blfs/nested/deep')).toBe(true);
        expect(await provider.directoryExists('@blfs/nested')).toBe(true);
    });

    it('testVisibilityWithAlias', async () => {
        await provider.write('@bltmp/visibility-test.txt', 'content');
        await provider.write('@blfs/visibility-test.txt', 'content');

        expect(['public', 'private']).toContain(await provider.visibility('@bltmp/visibility-test.txt'));
        expect(['public', 'private']).toContain(await provider.visibility('@blfs/visibility-test.txt'));
    });

    it('testSetVisibilityWithAlias', async () => {
        await provider.write('@bltmp/set-visibility.txt', 'content');
        await provider.write('@blfs/set-visibility.txt', 'content');

        await provider.setVisibility('@bltmp/set-visibility.txt', 'private');
        await provider.setVisibility('@blfs/set-visibility.txt', 'private');

        expect(await provider.visibility('@bltmp/set-visibility.txt')).toBe('private');
        expect(await provider.visibility('@blfs/set-visibility.txt')).toBe('private');

        await provider.setVisibility('@bltmp/set-visibility.txt', 'public');
        await provider.setVisibility('@blfs/set-visibility.txt', 'public');

        expect(await provider.visibility('@bltmp/set-visibility.txt')).toBe('public');
        expect(await provider.visibility('@blfs/set-visibility.txt')).toBe('public');
    });

    it('testStreamCrossFilesystem', async () => {
        const content = 'Cross filesystem stream content';

        await provider.writeStream('@bltmp/cross-stream.txt', streamOf(content));

        const readStream = await provider.readStream('@bltmp/cross-stream.txt');
        await provider.writeStream('@blfs/cross-stream.txt', readStream);

        expect(await provider.fileExists('@blfs/cross-stream.txt')).toBe(true);
        expect((await provider.read('@blfs/cross-stream.txt')).toString()).toBe(content);
        expect(await provider.read('@bltmp/cross-stream.txt')).toEqual(await provider.read('@blfs/cross-stream.txt'));
    });

    it('testGetDefaultAndTempAlias', () => {
        expect(provider.getDefaultAlias()).toBe('@blfs');
        expect(provider.getTempAlias()).toBe('@bltmp');

        const custom = new FileProvider({ filesystems: {}, defaultAlias: '@store', tempAlias: '@scratch' });
        expect(custom.getDefaultAlias()).toBe('@store');
        expect(custom.getTempAlias()).toBe('@scratch');
    });

    it('testGetAliasesFiltersTemp', () => {
        const withTmp = provider.getAliases();
        expect(withTmp).toContain('@bltmp');
        expect(withTmp).toContain('@blfs');

        const withoutTmp = provider.getAliases(false);
        expect(withoutTmp).not.toContain('@bltmp');
        expect(withoutTmp).toContain('@blfs');
    });

    it('testTempAliasIsConfigurableNotHardcoded', () => {
        const custom = new FileProvider({ filesystems: {}, defaultAlias: '@blfs', tempAlias: '@scratch' });
        custom.addFilesystem('@scratch', provider.getFilesystem('@bltmp'));
        custom.addFilesystem('@blfs', provider.getFilesystem('@blfs'));

        expect(custom.getTempAlias()).toBe('@scratch');
        expect(custom.getAliases()).toContain('@scratch');
        expect(custom.getAliases(false)).not.toContain('@scratch');
        expect(custom.getAliases(false)).toContain('@blfs');
    });

    it('testIsTempPath', () => {
        expect(provider.isTempPath('@bltmp/upload.txt')).toBe(true);
        expect(provider.isTempPath('@blfs/stored.txt')).toBe(false);
        expect(provider.isTempPath('no-prefix.txt')).toBe(false);

        const custom = new FileProvider({ filesystems: {}, defaultAlias: '@blfs', tempAlias: '@scratch' });
        expect(custom.isTempPath('@scratch/wip.txt')).toBe(true);
        expect(custom.isTempPath('@bltmp/wip.txt')).toBe(false);
    });
});

/**
 * What the spec of the port measures and the Cests of the PHP do not: permissions on disk, the table « file
 * operations » of `SPEC_FILEPROVIDER.md`, the errors of the package.
 */
describe('FileProvider — rules of the port', () => {
    let helper: FilesystemHelper;
    let provider: FileProvider;

    beforeEach(async () => {
        helper = new FilesystemHelper();
        provider = new FileProvider({
            filesystems: {
                '@bltmp': await helper.localConfig('tmp'),
                '@blfs': await helper.localConfig('storage'),
            },
        });
    });

    afterEach(async () => {
        await helper.cleanupLocal();
    });

    it('creates directories in 0700 and files in 0644, 0600 once private', async () => {
        const root = await helper.localPath('storage');
        await provider.write('@blfs/a/b/file.txt', 'content');
        await provider.createDirectory('@blfs/explicit');

        expect((await stat(join(root, 'a'))).mode & 0o777).toBe(0o700);
        expect((await stat(join(root, 'a/b'))).mode & 0o777).toBe(0o700);
        expect((await stat(join(root, 'explicit'))).mode & 0o777).toBe(0o700);
        expect((await stat(join(root, 'a/b/file.txt'))).mode & 0o777).toBe(0o644);

        await provider.setVisibility('@blfs/a/b/file.txt', 'private');
        expect((await stat(join(root, 'a/b/file.txt'))).mode & 0o777).toBe(0o600);
    });

    it('reads a directory as an empty content and raises on a missing file', async () => {
        await provider.createDirectory('@blfs/dir');

        expect((await provider.read('@blfs/dir')).length).toBe(0);
        await expect(provider.read('@blfs/missing.txt')).rejects.toBeInstanceOf(FlystorageError);
    });

    it('tells the MIME type by the content first, by the extension next', async () => {
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
        await provider.write('@blfs/picture.jpg', png);
        await provider.write('@blfs/notes.txt', 'plain text');

        expect(await provider.mimeType('@blfs/picture.jpg')).toBe('image/png');
        expect(await provider.mimeType('@blfs/notes.txt')).toBe('text/plain');
    });

    it('lists nothing for a missing directory or a file, five fields otherwise', async () => {
        await provider.write('@blfs/list/file.txt', 'content');
        await provider.createDirectory('@blfs/list/sub');

        expect(await provider.listContents('@blfs/missing')).toEqual([]);
        expect(await provider.listContents('@blfs/list/file.txt')).toEqual([]);

        const entries = await provider.listContents('@blfs/list');
        const file = entries.find((entry) => entry.type === 'file');
        const directory = entries.find((entry) => entry.type === 'directory');

        expect(file).toEqual({
            type: 'file',
            path: 'list/file.txt',
            size: 7,
            lastModified: expect.any(Number),
            visibility: 'public',
        });
        expect(Number.isInteger(file?.lastModified)).toBe(true);
        expect(directory?.path).toBe('list/sub');
        expect(directory?.visibility).toBe('private');
    });

    it('leaves a file untouched when it is deleted as a directory', async () => {
        await provider.write('@blfs/keep.txt', 'content');

        await provider.deleteDirectory('@blfs/keep.txt');

        expect(await provider.fileExists('@blfs/keep.txt')).toBe(true);
    });

    it('raises a catchable error and creates nothing when the source of a transfer is missing', async () => {
        await expect(provider.copy('@bltmp/missing.txt', '@blfs/copied.txt')).rejects.toBeInstanceOf(FileProviderError);
        await expect(provider.move('@bltmp/missing.txt', '@blfs/moved.txt')).rejects.toBeInstanceOf(FlystorageError);

        expect(await provider.fileExists('@blfs/copied.txt')).toBe(false);
        expect(await provider.fileExists('@blfs/moved.txt')).toBe(false);
    });

    it('refuses a path that leaves the root and normalizes the others', async () => {
        await expect(provider.write('@blfs/../outside.txt', 'content')).rejects.toBeInstanceOf(FlystorageError);

        await provider.write('@blfs/a/../y.txt', 'content');
        await provider.write('@blfs/d//x.txt', 'content');

        expect(await provider.fileExists('@blfs/y.txt')).toBe(true);
        expect(await provider.fileExists('@blfs/d/x.txt')).toBe(true);
    });

    it('exports the error of a path that leaves the root: the cause of what the operation raises', async () => {
        const catchError = (operation: Promise<unknown>): Promise<unknown> => {
            return operation.then(() => {
                return undefined;
            }, (error: unknown) => {
                return error;
            });
        };
        const climbs = [
            await catchError(provider.fileExists('@bltmp/../outside.txt')),
            await catchError(provider.write('@bltmp/../outside.txt', 'content')),
            await catchError(provider.delete('@bltmp/sub/../../outside.txt')),
        ];
        const missing = await catchError(provider.read('@bltmp/missing.txt'));

        for (const error of climbs) {
            expect(error).toBeInstanceOf(FlystorageError);
            expect((error as Error).cause).toBeInstanceOf(PathTraversalDetected);
        }

        expect(missing).toBeInstanceOf(FlystorageError);
        expect((missing as Error).cause).not.toBeInstanceOf(PathTraversalDetected);
    });

    it('raises when no filesystem is configured', async () => {
        const empty = new FileProvider({ filesystems: {} });

        await expect(empty.fileExists('x.txt')).rejects.toThrow('No filesystems configured.');
    });
});
