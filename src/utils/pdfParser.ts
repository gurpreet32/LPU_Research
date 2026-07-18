import * as pdfjs from 'pdfjs-dist';

// Configure pdfjs worker locally using Vite's URL asset loading
// This bundles the worker directly with the application, ensuring offline capabilities
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface ParsedPdfResult {
  fileName: string;
  fileSize: number;
  text: string;
  pageCount: number;
}

/**
 * Extracts text content from a PDF file in the browser.
 * Limit processing to a maximum number of pages to avoid memory issues and API token limits.
 */
export async function extractTextFromPdf(file: File, maxPages: number = 10): Promise<ParsedPdfResult> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    
    let text = '';
    const pageCount = pdf.numPages;
    // Process pages: intro (pages 1-5) and conclusion/results (last pages) if document is long
    const pagesToRead = new Set<number>();
    
    // Always read first few pages
    for (let i = 1; i <= Math.min(pageCount, 6); i++) {
      pagesToRead.add(i);
    }
    
    // If it's a long paper, also read the last 3 pages (typically where results and discussions are)
    if (pageCount > 6) {
      for (let i = Math.max(7, pageCount - 2); i <= pageCount; i++) {
        pagesToRead.add(i);
      }
    }

    // Convert Set back to a sorted array and limit to maxPages
    const targetPages = Array.from(pagesToRead)
      .sort((a, b) => a - b)
      .slice(0, maxPages);

    for (const pageNum of targetPages) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item: any) => item.str || '')
        .join(' ');
      
      text += `--- PAGE ${pageNum} ---\n${pageText}\n\n`;
    }

    return {
      fileName: file.name,
      fileSize: file.size,
      text: text.trim(),
      pageCount
    };
  } catch (error) {
    console.error(`Error parsing PDF ${file.name}:`, error);
    throw new Error(`Failed to parse PDF: ${error instanceof Error ? error.message : String(error)}`);
  }
}
