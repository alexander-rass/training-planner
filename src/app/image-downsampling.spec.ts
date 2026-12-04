import { downsampleImage } from './image-downsampling';
import { vi } from 'vitest';

describe('downsampleImage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('converts an image to JPEG and reduces dimensions to stay under the requested byte limit', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 1000, height: 500, close })),
    );

    const nativeCreateElement = document.createElement.bind(document);
    const canvas = nativeCreateElement('canvas');
    const context = {
      fillStyle: '',
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    };
    const toBlob = vi.fn((callback: BlobCallback, type = 'image/jpeg') => {
      callback(new Blob([new Uint8Array(canvas.width * canvas.height)], { type }));
    });
    Object.defineProperty(canvas, 'getContext', { value: () => context });
    Object.defineProperty(canvas, 'toBlob', { value: toBlob });
    vi.spyOn(document, 'createElement').mockImplementation((tagName, options) =>
      tagName === 'canvas' ? canvas : nativeCreateElement(tagName, options),
    );

    const result = await downsampleImage(
      new File(['source'], 'photo.png', { type: 'image/png' }),
      100_000,
    );

    expect(result.mimeType).toBe('image/jpeg');
    expect(atob(result.base64).length).toBeLessThanOrEqual(100_000);
    expect(toBlob).toHaveBeenCalledTimes(2);
    expect(context.drawImage).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalledOnce();
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });

  it('rejects invalid size limits', async () => {
    await expect(
      downsampleImage(new File(['source'], 'photo.jpg', { type: 'image/jpeg' }), 0),
    ).rejects.toThrow(RangeError);
  });
});
