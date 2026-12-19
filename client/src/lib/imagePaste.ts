/**
 * Compresses a pasted, dropped, or selected image into a crisp, compact
 * data URI suitable for live Socket.IO sync to 30+ classroom participants.
 */
export function compressImageFile(file: File, maxDim = 1400): Promise<{
  dataUrl: string;
  aspect: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const natW = img.naturalWidth || 1;
        const natH = img.naturalHeight || 1;
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const targetW = Math.max(1, Math.round(natW * scale));
        const targetH = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        // White fill prevents transparent PNG screenshots from turning black when JPEG-encoded
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        let dataUrl = canvas.toDataURL('image/webp', 0.84);
        if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 1_200_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > 1_300_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 1_380_000) {
          reject(new Error('Image is too large even after compression.'));
          return;
        }
        resolve({ dataUrl, aspect: targetW / targetH });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
