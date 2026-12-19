/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { OverlayOptions, Sharp } from 'sharp';
import { ImageDriver, ImageFormat, ImageOperation, MediaType } from './file-provider.enums';
import type { IImageFrame, IImageOperation } from './file-provider.interfaces';
import { ImageProcessorError } from './image-processor.errors';

type SharpFactory = typeof import('sharp').default;

/**
 * The MIME types the processing takes. SVG is never processed; BMP and TIFF are returned untouched.
 */
const PROCESSED_MIME_TYPES: string[] = [MediaType.JPEG, MediaType.PNG, MediaType.GIF, MediaType.WEBP, MediaType.AVIF];

/**
 * The output formats the PHP encodes and this port refuses.
 */
const REFUSED_FORMATS: string[] = [ImageFormat.BMP, ImageFormat.TIFF, ImageFormat.TIF];

const DEFAULT_QUALITY = 90;

const WHITE = '#ffffff';

const BLACK = '#000000';

/**
 * The luma of the PHP GD driver (ITU-R 601), on the three channels.
 */
const LUMA: [[number, number, number], [number, number, number], [number, number, number]] = [
    [0.299, 0.587, 0.114],
    [0.299, 0.587, 0.114],
    [0.299, 0.587, 0.114],
];

const START = 0;

const CENTER = 1;

const END = 2;

/**
 * Where a position anchors on each axis: `[horizontal, vertical]`. The names and their synonyms are the ones of the
 * PHP image library; an unknown name anchors top left.
 */
const ANCHORS: Record<string, [number, number]> = {
    'top-left': [START, START],
    'left-top': [START, START],
    'top': [CENTER, START],
    'top-center': [CENTER, START],
    'top-middle': [CENTER, START],
    'center-top': [CENTER, START],
    'middle-top': [CENTER, START],
    'top-right': [END, START],
    'right-top': [END, START],
    'left': [START, CENTER],
    'left-center': [START, CENTER],
    'left-middle': [START, CENTER],
    'center-left': [START, CENTER],
    'middle-left': [START, CENTER],
    'center': [CENTER, CENTER],
    'middle': [CENTER, CENTER],
    'center-center': [CENTER, CENTER],
    'middle-middle': [CENTER, CENTER],
    'right': [END, CENTER],
    'right-center': [END, CENTER],
    'right-middle': [END, CENTER],
    'center-right': [END, CENTER],
    'middle-right': [END, CENTER],
    'bottom-left': [START, END],
    'left-bottom': [START, END],
    'bottom': [CENTER, END],
    'bottom-center': [CENTER, END],
    'bottom-middle': [CENTER, END],
    'center-bottom': [CENTER, END],
    'middle-bottom': [CENTER, END],
    'bottom-right': [END, END],
    'right-bottom': [END, END],
};

/**
 * The image processing of the file provider, on `sharp` — the role of Intervention Image in the PHP. `sharp` is an
 * optional peer dependency: without it nothing is processed and a content passes through untouched.
 *
 * Every operation is one `sharp` pass, in the order of call, frame by frame; the rendering aimed at is the one of the
 * PHP GD driver.
 */
export class ImageProcessor {
    private readonly driver: string | null;

    private factory: Promise<SharpFactory | null> | null = null;

    /**
     * @param driver `sharp`, or `null`: `sharp` when it is installed, no processing otherwise
     */
    constructor(driver: string | null = null) {
        if (driver !== null && driver !== ImageDriver.SHARP) {
            throw new ImageProcessorError(`Unknown driver: ${driver}`);
        }

        this.driver = driver;
    }

    /**
     * Whether a driver is there to process images. A driver asked by name and not installed raises.
     */
    async isAvailable(): Promise<boolean> {
        const factory = await this.sharpFactory();

        return factory !== null;
    }

    /**
     * Whether the processing takes this MIME type.
     */
    supports(mimeType: string): boolean {
        return PROCESSED_MIME_TYPES.includes(mimeType);
    }

    /**
     * Whether a content of this MIME type is processed: a type the processing takes and a driver to process it.
     */
    async isProcessable(mimeType: string): Promise<boolean> {
        let isProcessable = this.supports(mimeType);

        if (isProcessable === true) {
            isProcessable = await this.isAvailable();
        }

        return isProcessable;
    }

    /**
     * Apply the operations to an image and encode it. A content that is not processable is returned untouched.
     *
     * @param quality `null` for 90; ignored by PNG and GIF
     * @param format `null` for the format of the source; an unknown value encodes a JPEG
     */
    async process(
        contents: Buffer,
        mimeType: string,
        operations: IImageOperation[],
        quality: number | null = null,
        format: string | null = null,
    ): Promise<Buffer> {
        let processed = contents;
        const isProcessable = await this.isProcessable(mimeType);

        if (isProcessable === true) {
            const sharp = await this.sharpFactory() as SharpFactory;

            try {
                const outputFormat = format ?? this.mimeTypeFormat(mimeType);
                if (REFUSED_FORMATS.includes(outputFormat) === true) {
                    throw new ImageProcessorError(`Unsupported output format: ${outputFormat}`);
                }

                const isAnimated = mimeType === MediaType.GIF && outputFormat === ImageFormat.GIF;
                const metadata = await sharp(contents, { animated: isAnimated }).metadata();
                let frames = await this.decode(sharp, contents, isAnimated, metadata.pages ?? 1);

                for (const operation of operations) {
                    frames = await this.applyOperation(sharp, frames, operation);
                }

                processed = await this.encode(sharp, frames, outputFormat, quality ?? DEFAULT_QUALITY, metadata.delay, metadata.loop);
            } catch (error: unknown) {
                if (error instanceof ImageProcessorError) {
                    throw error;
                }
                const message = error instanceof Error ? error.message : String(error);
                throw new ImageProcessorError(message, { cause: error });
            }
        }

        return processed;
    }

    /**
     * The `sharp` module, imported once; `null` when it is not installed and no driver was asked by name.
     */
    private async sharpFactory(): Promise<SharpFactory | null> {
        if (this.factory === null) {
            this.factory = this.importSharp();
        }

        const factory = await this.factory;

        if (factory === null && this.driver !== null) {
            throw new ImageProcessorError(`Driver "${this.driver}" is not available`);
        }

        return factory;
    }

    private async importSharp(): Promise<SharpFactory | null> {
        let factory: SharpFactory | null = null;

        try {
            const module = await import('sharp');
            factory = module.default;
        } catch {
            factory = null;
        }

        return factory;
    }

    /**
     * The output format of a source when none is asked.
     */
    private mimeTypeFormat(mimeType: string): string {
        let format: string = ImageFormat.JPG;

        if (mimeType === MediaType.PNG) {
            format = ImageFormat.PNG;
        } else if (mimeType === MediaType.GIF) {
            format = ImageFormat.GIF;
        } else if (mimeType === MediaType.WEBP) {
            format = ImageFormat.WEBP;
        } else if (mimeType === MediaType.AVIF) {
            format = ImageFormat.AVIF;
        }

        return format;
    }

    /**
     * The frames of an image, oriented as its EXIF data tell: every frame of an animation, the first one otherwise.
     */
    private async decode(sharp: SharpFactory, contents: Buffer, isAnimated: boolean, pages: number): Promise<IImageFrame[]> {
        const { data, info } = await sharp(contents, { animated: isAnimated })
            .autoOrient()
            .toColourspace('srgb')
            .raw()
            .toBuffer({ resolveWithObject: true });
        const count = isAnimated === true ? pages : 1;
        const height = info.height / count;
        const size = data.length / count;
        const frames: IImageFrame[] = [];

        for (let index = 0; index < count; index++) {
            frames.push({
                data: data.subarray(index * size, (index + 1) * size),
                width: info.width,
                height,
                channels: info.channels,
            });
        }

        return frames;
    }

    /**
     * The image out of its frames, in the output format. A JPEG flattens the transparency on white; a WebP of
     * quality 100 is lossless; PNG and GIF ignore the quality.
     */
    private async encode(
        sharp: SharpFactory,
        frames: IImageFrame[],
        format: string,
        quality: number,
        delay: number[] | undefined,
        loop: number | undefined,
    ): Promise<Buffer> {
        const first = frames[0];
        const isAnimated = frames.length > 1;
        let pipeline = sharp(Buffer.concat(frames.map((frame) => frame.data)), {
            raw: {
                width: first.width,
                height: first.height * frames.length,
                channels: first.channels,
                pageHeight: first.height,
            },
        });

        if (format === ImageFormat.PNG) {
            pipeline = pipeline.png();
        } else if (format === ImageFormat.GIF && isAnimated === true) {
            pipeline = pipeline.gif({ delay, loop });
        } else if (format === ImageFormat.GIF) {
            pipeline = pipeline.gif();
        } else if (format === ImageFormat.WEBP && quality === 100) {
            pipeline = pipeline.webp({ lossless: true });
        } else if (format === ImageFormat.WEBP) {
            pipeline = pipeline.webp({ quality });
        } else if (format === ImageFormat.AVIF) {
            pipeline = pipeline.avif({ quality });
        } else {
            pipeline = pipeline.flatten({ background: WHITE }).jpeg({ quality });
        }

        return await pipeline.toBuffer();
    }

    /**
     * One operation on every frame. An animated image cannot be rotated.
     */
    private async applyOperation(sharp: SharpFactory, frames: IImageFrame[], operation: IImageOperation): Promise<IImageFrame[]> {
        if (operation.operation === ImageOperation.ROTATE && frames.length > 1) {
            throw new ImageProcessorError('Unable to rotate an animated image.');
        }

        const applied: IImageFrame[] = [];

        for (const frame of frames) {
            applied.push(await this.applyFrameOperation(sharp, frame, operation));
        }

        return applied;
    }

    private async applyFrameOperation(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        let applied = frame;

        if (operation.operation === ImageOperation.SCALE) {
            applied = await this.scale(sharp, frame, operation);
        } else if (operation.operation === ImageOperation.COVER) {
            applied = await this.cover(sharp, frame, operation);
        } else if (operation.operation === ImageOperation.PAD) {
            applied = await this.pad(sharp, frame, operation);
        } else if (operation.operation === ImageOperation.WATERMARK) {
            applied = await this.watermark(sharp, frame, operation);
        } else if (operation.operation === ImageOperation.CROP) {
            applied = await this.crop(sharp, frame, operation);
        } else if (operation.operation === ImageOperation.ROTATE) {
            applied = await this.rotate(sharp, frame, operation);
        } else if (operation.operation === ImageOperation.FLIP) {
            applied = await this.flip(sharp, frame, operation);
        } else if (operation.operation === ImageOperation.GRAYSCALE) {
            applied = await this.grayscale(sharp, frame);
        } else if (operation.operation === ImageOperation.BLUR) {
            applied = await this.blur(sharp, frame, operation);
        }

        return applied;
    }

    /**
     * A `sharp` pass over the pixels of a frame.
     */
    private framePipeline(sharp: SharpFactory, frame: IImageFrame): Sharp {
        return sharp(frame.data, {
            raw: {
                width: frame.width,
                height: frame.height,
                channels: frame.channels,
            },
        });
    }

    /**
     * The frame a pass renders.
     */
    private async renderFrame(pipeline: Sharp): Promise<IImageFrame> {
        const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });

        return {
            data,
            width: info.width,
            height: info.height,
            channels: info.channels,
        };
    }

    /**
     * Resize to fit in the box, proportions kept.
     */
    private async scale(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        return await this.renderFrame(this.framePipeline(sharp, frame).resize({
            width: operation.width ?? undefined,
            height: operation.height ?? undefined,
            fit: 'inside',
        }));
    }

    /**
     * Resize to fill the box, the overflow cut around the centre.
     */
    private async cover(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        return await this.renderFrame(this.framePipeline(sharp, frame).resize({
            width: operation.width ?? undefined,
            height: operation.height ?? undefined,
            fit: 'cover',
        }));
    }

    /**
     * Resize to fit in the box and fill the rest with the background.
     */
    private async pad(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        const background = operation.background ?? BLACK;

        return await this.renderFrame(this.framePipeline(sharp, frame).resize({
            width: operation.width ?? undefined,
            height: operation.height ?? undefined,
            fit: 'contain',
            background: /^[0-9a-f]{3,8}$/i.test(background) === true ? `#${background}` : background,
        }));
    }

    /**
     * Without `x`, a cover. With `x`, the zone at `(x, y)`: cut out when it lies inside the image, drawn as the GD
     * driver draws it otherwise — white before the image, black past it.
     */
    private async crop(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        const width = operation.width ?? 0;
        const height = operation.height ?? 0;
        const x = operation.x ?? null;
        const y = operation.y ?? 0;
        let cropped: IImageFrame;

        if (x === null) {
            cropped = await this.cover(sharp, frame, operation);
        } else if (x >= 0 && y >= 0 && x + width <= frame.width && y + height <= frame.height) {
            cropped = await this.renderFrame(this.framePipeline(sharp, frame).extract({ left: x, top: y, width, height }));
        } else {
            cropped = await this.cropOutOfBounds(sharp, frame, width, height, x, y);
        }

        return cropped;
    }

    /**
     * The crop of the GD driver when the zone leaves the image: a white canvas of the asked size, on which a
     * rectangle of the source is copied at `(-x, -y)`; what that rectangle reads outside the source is black.
     */
    private async cropOutOfBounds(
        sharp: SharpFactory,
        frame: IImageFrame,
        width: number,
        height: number,
        x: number,
        y: number,
    ): Promise<IImageFrame> {
        const copiedWidth = width < frame.width ? width + x : frame.width;
        const copiedHeight = height < frame.height ? height + y : frame.height;
        const overlays: OverlayOptions[] = [];

        const copiedLeft = Math.max(0, -x);
        const copiedTop = Math.max(0, -y);
        const copiedRight = Math.min(width, copiedWidth - x);
        const copiedBottom = Math.min(height, copiedHeight - y);

        if (copiedRight > copiedLeft && copiedBottom > copiedTop) {
            overlays.push({
                input: {
                    create: {
                        width: copiedRight - copiedLeft,
                        height: copiedBottom - copiedTop,
                        channels: 3,
                        background: BLACK,
                    },
                },
                left: copiedLeft,
                top: copiedTop,
            });
        }

        const sourceRight = Math.min(copiedRight, frame.width - x);
        const sourceBottom = Math.min(copiedBottom, frame.height - y);

        if (sourceRight > copiedLeft && sourceBottom > copiedTop) {
            const source = await this.renderFrame(this.framePipeline(sharp, frame).extract({
                left: copiedLeft + x,
                top: copiedTop + y,
                width: sourceRight - copiedLeft,
                height: sourceBottom - copiedTop,
            }));
            overlays.push({
                input: source.data,
                raw: {
                    width: source.width,
                    height: source.height,
                    channels: source.channels,
                },
                left: copiedLeft,
                top: copiedTop,
            });
        }

        return await this.renderFrame(sharp({
            create: {
                width,
                height,
                channels: frame.channels === 4 ? 4 : 3,
                background: WHITE,
            },
        }).composite(overlays));
    }

    /**
     * Rotate counter-clockwise, as the PHP does; the corners are white.
     */
    private async rotate(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        return await this.renderFrame(this.framePipeline(sharp, frame).rotate(-(operation.angle ?? 0), { background: WHITE }));
    }

    /**
     * `horizontal` mirrors left and right; any other value mirrors top and bottom.
     */
    private async flip(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        const pipeline = this.framePipeline(sharp, frame);

        return await this.renderFrame(operation.direction === 'horizontal' ? pipeline.flop() : pipeline.flip());
    }

    private async grayscale(sharp: SharpFactory, frame: IImageFrame): Promise<IImageFrame> {
        return await this.renderFrame(this.framePipeline(sharp, frame).recomb(LUMA));
    }

    /**
     * Blur by an amount of the PHP scale: nothing at zero or below, `sigma = √(amount / 2)` above.
     */
    private async blur(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        const amount = operation.amount ?? 0;
        let blurred = frame;

        if (amount > 0) {
            blurred = await this.renderFrame(this.framePipeline(sharp, frame).blur({ sigma: Math.sqrt(amount / 2) }));
        }

        return blurred;
    }

    /**
     * Lay a mark over the frame at a position, a padding away from the edges it anchors to. What leaves the frame
     * is cut.
     */
    private async watermark(sharp: SharpFactory, frame: IImageFrame, operation: IImageOperation): Promise<IImageFrame> {
        const mark = await this.renderFrame(sharp(operation.image).autoOrient().toColourspace('srgb'));
        const position = operation.position ?? 'bottom-right';
        const padding = operation.padding ?? 0;
        const [frameX, frameY] = this.pivot(position, frame.width, frame.height, padding);
        const [markX, markY] = this.pivot(position, mark.width, mark.height, 0);
        const left = frameX - markX;
        const top = frameY - markY;
        const visibleLeft = Math.max(0, left);
        const visibleTop = Math.max(0, top);
        const visibleRight = Math.min(frame.width, left + mark.width);
        const visibleBottom = Math.min(frame.height, top + mark.height);
        let marked = frame;

        if (visibleRight > visibleLeft && visibleBottom > visibleTop) {
            const visible = await this.renderFrame(this.framePipeline(sharp, mark).extract({
                left: visibleLeft - left,
                top: visibleTop - top,
                width: visibleRight - visibleLeft,
                height: visibleBottom - visibleTop,
            }));
            marked = await this.renderFrame(this.framePipeline(sharp, frame).composite([
                {
                    input: visible.data,
                    raw: {
                        width: visible.width,
                        height: visible.height,
                        channels: visible.channels,
                    },
                    left: visibleLeft,
                    top: visibleTop,
                },
            ]));
        }

        return marked;
    }

    /**
     * The point of a rectangle a position names, moved by an offset away from the edges it anchors to.
     */
    private pivot(position: string, width: number, height: number, offset: number): [number, number] {
        const [horizontal, vertical] = ANCHORS[position.toLowerCase()] ?? [START, START];

        return [
            this.pivotCoordinate(horizontal, width, offset),
            this.pivotCoordinate(vertical, height, offset),
        ];
    }

    private pivotCoordinate(anchor: number, size: number, offset: number): number {
        let coordinate = offset;

        if (anchor === CENTER) {
            coordinate = Math.round(size / 2) + offset;
        } else if (anchor === END) {
            coordinate = size - offset;
        }

        return coordinate;
    }
}
