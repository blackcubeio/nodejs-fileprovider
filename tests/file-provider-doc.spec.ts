/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { FileStorage } from '@flystorage/file-storage';
import { FileProvider } from '../src/file-provider';
import { FileProviderAlias, ImageDriver } from '../src/file-provider.enums';
import { FileProviderError } from '../src/file-provider.errors';
import { ImageProcessor } from '../src/image-processor';
import { contentsOf, FilesystemHelper, streamOf } from './support/filesystem-helper';
import { colorAt, hasSharp, sizeOf, testImage } from './support/image-helper';

const sharpIt = (await hasSharp()) === true ? it : it.skip;

/**
 * The port of `tests/DocExamples/FileProviderDocCest.php`: one case per method of the Cest, same name — the examples
 * of the documentation, replayed. Where the Cest checks a PHP interface, the port checks the class that stands for
 * it; where it names the `gd` driver, the port names `sharp`. The cases that process an image need `sharp` and are
 * skipped without it.
 */
describe('FileProviderDocCest', () => {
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

        await provider.write('@blfs/image.jpg', await testImage());
    });

    afterEach(async () => {
        await helper.cleanupLocal();
    });

    it('testReadmeQuickstart', async () => {
        const content = 'binary data';
        await provider.write('@bltmp/upload.jpg', content);

        await provider.move('@bltmp/upload.jpg', '@blfs/images/photo.jpg');

        expect((await provider.read('@blfs/images/photo.jpg')).toString()).toBe(content);
    });

    sharpIt('testReadmeImageProcessing', async () => {
        await provider.write('@blfs/images/photo.jpg', await testImage());

        const thumbnail = await provider.cover(200, 200).read('@blfs/images/photo.jpg');

        expect(thumbnail.length).toBeGreaterThan(0);
        const size = await sizeOf(thumbnail);
        expect(size.width).toBe(200);
        expect(size.height).toBe(200);
    });

    it('testConstructorWithDefaults', () => {
        const defaults = new FileProvider({
            filesystems: {},
            defaultAlias: '@blfs',
        });

        expect(defaults).toBeInstanceOf(FileProvider);
    });

    it('testAddAndGetFilesystem', () => {
        expect(provider.getFilesystem('@blfs')).toBeInstanceOf(FileStorage);
    });

    it('testHasFilesystem', () => {
        expect(provider.hasFilesystem('@blfs')).toBe(true);
        expect(provider.hasFilesystem('@unknown')).toBe(false);
    });

    it('testGetAliases', () => {
        const aliases = provider.getAliases();

        expect(aliases).toContain('@bltmp');
        expect(aliases).toContain('@blfs');
    });

    it('testGetFilesystemThrowsOnUnknown', () => {
        expect(() => provider.getFilesystem('@unknown')).toThrow(FileProviderError);
    });

    it('testResolvePath', () => {
        expect(provider.extractPaths('@blfs/images/photo.jpg')).toEqual(['@blfs', 'images/photo.jpg']);
        expect(provider.extractPaths('no-prefix.txt')).toEqual(['@blfs', 'no-prefix.txt']);
    });

    it('testCanHandle', () => {
        expect(provider.canHandle('@blfs/file.jpg')).toBe(true);
        expect(provider.canHandle('@unknown/file.jpg')).toBe(false);
    });

    it('testWriteAndRead', async () => {
        const content = 'test content';
        await provider.write('@bltmp/upload.jpg', content);

        expect((await provider.read('@bltmp/upload.jpg')).toString()).toBe(content);
    });

    it('testWriteStreamAndReadStream', async () => {
        const content = 'stream content';
        await provider.writeStream('@blfs/archive.zip', streamOf(content));

        const stream = await provider.readStream('@blfs/archive.zip');

        expect((await contentsOf(stream)).toString()).toBe(content);
    });

    it('testMoveSameFilesystem', async () => {
        await provider.write('@blfs/old-name.jpg', 'data');
        await provider.move('@blfs/old-name.jpg', '@blfs/new-name.jpg');

        expect(await provider.fileExists('@blfs/old-name.jpg')).toBe(false);
        expect(await provider.fileExists('@blfs/new-name.jpg')).toBe(true);
    });

    it('testMoveCrossFilesystem', async () => {
        await provider.write('@bltmp/upload.jpg', 'cross data');
        await provider.move('@bltmp/upload.jpg', '@blfs/moved-photo.jpg');

        expect(await provider.fileExists('@bltmp/upload.jpg')).toBe(false);
        expect(await provider.fileExists('@blfs/moved-photo.jpg')).toBe(true);
        expect((await provider.read('@blfs/moved-photo.jpg')).toString()).toBe('cross data');
    });

    it('testCopy', async () => {
        await provider.write('@blfs/original.jpg', 'original');
        await provider.copy('@blfs/original.jpg', '@bltmp/backup.jpg');

        expect(await provider.fileExists('@blfs/original.jpg')).toBe(true);
        expect(await provider.fileExists('@bltmp/backup.jpg')).toBe(true);
        expect((await provider.read('@bltmp/backup.jpg')).toString()).toBe('original');
    });

    it('testDeleteAndDirectoryOps', async () => {
        await provider.write('@blfs/old-file.jpg', 'to delete');
        expect(await provider.fileExists('@blfs/old-file.jpg')).toBe(true);
        await provider.delete('@blfs/old-file.jpg');
        expect(await provider.fileExists('@blfs/old-file.jpg')).toBe(false);

        await provider.createDirectory('@blfs/images');
        expect(await provider.directoryExists('@blfs/images')).toBe(true);

        await provider.write('@bltmp/chunks/part1.bin', 'chunk');
        await provider.deleteDirectory('@bltmp/chunks');
        expect(await provider.directoryExists('@bltmp/chunks')).toBe(false);
    });

    it('testFileExistsDirectoryExistsHas', async () => {
        expect(await provider.fileExists('@blfs/image.jpg')).toBe(true);
        expect(await provider.fileExists('@blfs/missing.jpg')).toBe(false);

        await provider.createDirectory('@blfs/subdir');
        expect(await provider.directoryExists('@blfs/subdir')).toBe(true);

        expect(await provider.has('@blfs/image.jpg')).toBe(true);
        expect(await provider.has('@blfs/subdir')).toBe(true);
        expect(await provider.has('@blfs/nothing')).toBe(false);
    });

    it('testMetadata', async () => {
        expect(await provider.mimeType('@blfs/image.jpg')).toContain('image');
        expect(await provider.fileSize('@blfs/image.jpg')).toBeGreaterThan(0);
        expect(Number.isInteger(await provider.lastModified('@blfs/image.jpg'))).toBe(true);
    });

    it('testVisibility', async () => {
        const visibility = await provider.visibility('@blfs/image.jpg');

        expect(['public', 'private']).toContain(visibility);
    });

    it('testListContents', async () => {
        await provider.write('@blfs/list-a.txt', 'a');
        await provider.write('@blfs/list-b.txt', 'b');

        const contents = await provider.listContents('@blfs');

        expect(contents.length).toBeGreaterThanOrEqual(2);
    });

    sharpIt('testScaleOnRead', async () => {
        const scaled = await provider.scale(100).read('@blfs/image.jpg');

        expect((await sizeOf(scaled)).width).toBe(100);
    });

    sharpIt('testCoverOnRead', async () => {
        const covered = await provider.cover(100, 75).read('@blfs/image.jpg');

        const size = await sizeOf(covered);
        expect(size.width).toBe(100);
        expect(size.height).toBe(75);
    });

    sharpIt('testPadOnRead', async () => {
        const padded = await provider.pad(100, 100, '#ffffff').read('@blfs/image.jpg');

        const size = await sizeOf(padded);
        expect(size.width).toBe(100);
        expect(size.height).toBe(100);
    });

    sharpIt('testCropOnRead', async () => {
        const cropped = await provider.crop(50, 50).read('@blfs/image.jpg');

        const size = await sizeOf(cropped);
        expect(size.width).toBe(50);
        expect(size.height).toBe(50);
    });

    sharpIt('testRotateOnRead', async () => {
        const rotated = await provider.rotate(90).read('@blfs/image.jpg');

        const size = await sizeOf(rotated);
        expect(size.width).toBe(150);
        expect(size.height).toBe(200);
    });

    sharpIt('testFlipOnRead', async () => {
        const flipped = await provider.flip('horizontal').read('@blfs/image.jpg');

        expect((await sizeOf(flipped)).width).toBe(200);
    });

    sharpIt('testGreyscaleOnRead', async () => {
        const grey = await provider.grayscale().read('@blfs/image.jpg');

        const color = await colorAt(grey, 10, 10);
        expect(color.red).toBe(color.green);
    });

    sharpIt('testBlurOnRead', async () => {
        const blurred = await provider.blur(10).read('@blfs/image.jpg');

        expect((await sizeOf(blurred)).width).toBe(200);
    });

    sharpIt('testQualityOnRead', async () => {
        const high = await provider.quality(100).read('@blfs/image.jpg');
        const low = await provider.quality(10).read('@blfs/image.jpg');

        expect(low.length).toBeLessThan(high.length);
    });

    sharpIt('testFormatOnRead', async () => {
        const webp = await provider.format('webp').read('@blfs/image.jpg');

        expect(webp.length).toBeGreaterThan(0);
    });

    sharpIt('testChainingOnRead', async () => {
        const processed = await provider
            .cover(100, 75)
            .grayscale()
            .quality(85)
            .read('@blfs/image.jpg');

        const size = await sizeOf(processed);
        expect(size.width).toBe(100);
        expect(size.height).toBe(75);
    });

    sharpIt('testProcessorsOnWrite', async () => {
        await provider
            .pad(100, 100, '#ffffff')
            .write('@blfs/padded.jpg', await testImage());

        const size = await sizeOf(await provider.read('@blfs/padded.jpg'));
        expect(size.width).toBe(100);
        expect(size.height).toBe(100);
    });

    it('testConstants', () => {
        expect(FileProviderAlias.TMP).toBe('@bltmp');
        expect(FileProviderAlias.FS).toBe('@blfs');
    });

    it('testFlysystemLocalConstructor', async () => {
        const local = await helper.createLocalProvider('doctest-local');

        expect(local.getFilesystem('@blfs')).toBeInstanceOf(FileStorage);
    });

    sharpIt('testImageManagerFactoryCreate', async () => {
        expect(await new ImageProcessor().isAvailable()).toBe(true);
        expect(await new ImageProcessor(ImageDriver.SHARP).isAvailable()).toBe(true);
    });

    it('testFluentImmutability', () => {
        const original = provider;
        const scaled = original.scale(100);
        const covered = original.cover(100, 75);

        expect(scaled).not.toBe(original);
        expect(covered).not.toBe(original);
        expect(covered).not.toBe(scaled);
    });
});
