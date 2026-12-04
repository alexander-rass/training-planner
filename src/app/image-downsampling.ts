export interface DownsampledImage {
  mimeType: 'image/jpeg';
  base64: string;
}

export async function downsampleImage(file: File, maxBytes: number): Promise<DownsampledImage> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError('Image output size must be a positive number of bytes.');
  }

  const canvas = document.createElement('canvas');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not create an image processing context.');
    }

    let width = Math.max(1, bitmap.width);
    let height = Math.max(1, bitmap.height);
    for (let attempt = 0; attempt < 24; attempt += 1) {
      canvas.width = width;
      canvas.height = height;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, width, height);

      const jpeg = await encodeJpeg(canvas, 0.82);
      if (jpeg.size <= maxBytes) {
        return { mimeType: 'image/jpeg', base64: await blobToBase64(jpeg) };
      }

      if (width === 1 && height === 1) {
        break;
      }
      const scale = Math.min(0.9, Math.sqrt(maxBytes / jpeg.size) * 0.9);
      const nextWidth = Math.max(1, Math.floor(width * scale));
      const nextHeight = Math.max(1, Math.floor(height * scale));
      if (nextWidth === width && nextHeight === height) {
        if (width >= height) {
          width = Math.max(1, width - 1);
        } else {
          height = Math.max(1, height - 1);
        }
      } else {
        width = nextWidth;
        height = nextHeight;
      }
    }

    throw new Error('Could not reduce the image to the requested size.');
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    bitmap.close();
  }
}

function encodeJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not encode the image.'));
        } else if (blob.type !== 'image/jpeg') {
          reject(new Error('JPEG encoding is not available in this browser.'));
        } else {
          resolve(blob);
        }
      },
      'image/jpeg',
      quality,
    );
  });
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunks: string[] = [];
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
  }
  return btoa(chunks.join(''));
}
