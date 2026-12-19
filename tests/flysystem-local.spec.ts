/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { FileProvider } from '../src/file-provider';
import { contentsOf, FilesystemHelper, streamOf } from './support/filesystem-helper';

/**
 * The port of `tests/Local/FlysystemLocalCest.php`: one case per method of the Cest, same name. The Cest drives one
 * filesystem; here it is the single, default filesystem of a provider, reached by paths without alias.
 */
describe('FlysystemLocalCest', () => {
    let helper: FilesystemHelper;
    let fs: FileProvider;

    beforeEach(async () => {
        helper = new FilesystemHelper();
        fs = await helper.createLocalProvider();
    });

    afterEach(async () => {
        await helper.cleanupLocal();
    });

    it('testWriteAndRead', async () => {
        await fs.write('test.txt', 'Hello World');

        expect(await fs.fileExists('test.txt')).toBe(true);
        expect((await fs.read('test.txt')).toString()).toBe('Hello World');
    });

    it('testDelete', async () => {
        await fs.write('to-delete.txt', 'content');
        expect(await fs.fileExists('to-delete.txt')).toBe(true);

        await fs.delete('to-delete.txt');
        expect(await fs.fileExists('to-delete.txt')).toBe(false);
    });

    it('testCreateDirectoryAndWriteFile', async () => {
        await fs.write('subdir/file.txt', 'content');
        expect(await fs.directoryExists('subdir')).toBe(true);
        expect(await fs.fileExists('subdir/file.txt')).toBe(true);

        await fs.delete('subdir/file.txt');
        expect(await fs.fileExists('subdir/file.txt')).toBe(false);
    });

    it('testCopy', async () => {
        await fs.write('original.txt', 'original content');
        await fs.copy('original.txt', 'copy.txt');

        expect(await fs.fileExists('original.txt')).toBe(true);
        expect(await fs.fileExists('copy.txt')).toBe(true);
        expect((await fs.read('copy.txt')).toString()).toBe('original content');
    });

    it('testMove', async () => {
        await fs.write('source.txt', 'moved content');
        await fs.move('source.txt', 'destination.txt');

        expect(await fs.fileExists('source.txt')).toBe(false);
        expect(await fs.fileExists('destination.txt')).toBe(true);
        expect((await fs.read('destination.txt')).toString()).toBe('moved content');
    });

    it('testFileSize', async () => {
        const content = 'Test content for size';
        await fs.write('sized.txt', content);

        expect(await fs.fileSize('sized.txt')).toBe(content.length);
    });

    it('testMimeType', async () => {
        await fs.write('text.txt', 'plain text');

        expect(await fs.mimeType('text.txt')).toContain('text');
    });

    it('testListContents', async () => {
        await fs.write('file1.txt', 'content1');
        await fs.write('file2.txt', 'content2');
        await fs.createDirectory('subdir');
        await fs.write('subdir/file3.txt', 'content3');

        expect(await fs.listContents('')).toHaveLength(3);
        expect(await fs.listContents('', true)).toHaveLength(4);
    });

    it('testReadStream', async () => {
        await fs.write('stream.txt', 'stream content');
        const stream = await fs.readStream('stream.txt');

        expect((await contentsOf(stream)).toString()).toBe('stream content');
    });

    it('testWriteStream', async () => {
        await fs.writeStream('from-stream.txt', streamOf('stream write content'));

        expect(await fs.fileExists('from-stream.txt')).toBe(true);
        expect((await fs.read('from-stream.txt')).toString()).toBe('stream write content');
    });

    it('testHas', async () => {
        await fs.write('exists.txt', 'content');
        await fs.createDirectory('existing-dir');

        expect(await fs.has('exists.txt')).toBe(true);
        expect(await fs.has('existing-dir')).toBe(true);
        expect(await fs.has('does-not-exist.txt')).toBe(false);
    });
});
