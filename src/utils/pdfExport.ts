import { jsPDF } from 'jspdf';

/**
 * Converts a decrypted image (object URL or data URL) into a high-resolution A4 PDF Blob.
 */
export async function convertImageToPdfBlob(imageUrl: string, title?: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const isLandscape = img.width > img.height;
        const pdf = new jsPDF({
          orientation: isLandscape ? 'landscape' : 'portrait',
          unit: 'mm',
          format: 'a4'
        });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();

        // Standard 10mm margins
        const margin = 10;
        const availWidth = pageWidth - margin * 2;
        const availHeight = pageHeight - margin * 2;

        const imgRatio = img.width / img.height;
        const availRatio = availWidth / availHeight;

        let renderWidth = availWidth;
        let renderHeight = availHeight;

        if (imgRatio > availRatio) {
          renderHeight = availWidth / imgRatio;
        } else {
          renderWidth = availHeight * imgRatio;
        }

        const xPos = margin + (availWidth - renderWidth) / 2;
        const yPos = margin + (availHeight - renderHeight) / 2;

        // Determine image format for jsPDF
        const format = imageUrl.includes('png') ? 'PNG' : 'JPEG';
        pdf.addImage(img, format, xPos, yPos, renderWidth, renderHeight, undefined, 'FAST');

        if (title) {
          pdf.setProperties({
            title: title,
            creator: 'Shudkara Sovereign Vault'
          });
        }

        const pdfBlob = pdf.output('blob');
        resolve(pdfBlob);
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      reject(new Error('Failed to load image for PDF compilation'));
    };

    img.src = imageUrl;
  });
}

/**
 * Opens a decrypted image formatted as a high-resolution PDF directly in a new browser tab.
 */
export async function viewImageAsPdf(imageUrl: string, title?: string): Promise<void> {
  const blob = await convertImageToPdfBlob(imageUrl, title);
  const pdfUrl = URL.createObjectURL(blob);
  const newTab = window.open(pdfUrl, '_blank');
  if (!newTab) {
    // Popup was blocked, trigger direct download or navigate
    window.location.href = pdfUrl;
  }
}

/**
 * Compiles a decrypted image into an A4 PDF and triggers an immediate download.
 */
export async function downloadImageAsPdf(imageUrl: string, filename?: string): Promise<void> {
  const blob = await convertImageToPdfBlob(imageUrl, filename);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = (filename || 'document').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/\.pdf$/i, '');
  a.download = `${safeName}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
