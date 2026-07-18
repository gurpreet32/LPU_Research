import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ImageRun,
  AlignmentType,
  HeadingLevel
} from 'docx';
import type { ExtractedPaperData } from './geminiExtractor';

interface DocxCharts {
  metricChart?: string;
  timelineChart?: string;
}

/**
 * Converts a base64 image data URL to an ArrayBuffer.
 */
function base64ToArrayBuffer(base64Str: string): ArrayBuffer {
  const parts = base64Str.split(',');
  const base64Data = parts.length > 1 ? parts[1] : parts[0];
  const binaryString = window.atob(base64Data);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Generates and downloads a styled .docx report containing paper analysis details and graphs.
 */
export async function generateDocx(papers: ExtractedPaperData[], charts: DocxCharts): Promise<void> {
  const tableRows: TableRow[] = [];

  // Define Table Header Row
  const headerRow = new TableRow({
    children: [
      createHeaderCell("Paper Title", 25),
      createHeaderCell("Authors", 22),
      createHeaderCell("Year", 8),
      createHeaderCell("Summary (100 words)", 28),
      createHeaderCell("Quantitative Results", 17),
    ],
    tableHeader: true,
  });
  tableRows.push(headerRow);

  // Add Data Rows with Alternating Shading (Zebra Striping)
  papers.forEach((paper, index) => {
    const isEven = index % 2 === 0;
    const rowBg = isEven ? "FFFFFF" : "F8FAFC"; // Clean slate gray/white alternating rows
    
    const row = new TableRow({
      children: [
        createDataCell(paper.title, rowBg, true),
        createDataCell(paper.authors, rowBg),
        createDataCell(paper.year.toString(), rowBg, false, AlignmentType.CENTER),
        createDataCell(paper.brief, rowBg),
        createDataCell(paper.quantitativeResults, rowBg),
      ]
    });
    tableRows.push(row);
  });

  // Create document table
  const papersTable = new Table({
    width: {
      size: 100,
      type: WidthType.PERCENTAGE,
    },
    rows: tableRows,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 8, color: "CBD5E1" },
      bottom: { style: BorderStyle.SINGLE, size: 8, color: "CBD5E1" },
      left: { style: BorderStyle.SINGLE, size: 8, color: "E2E8F0" },
      right: { style: BorderStyle.SINGLE, size: 8, color: "E2E8F0" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "E2E8F0" },
      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "F1F5F9" },
    },
  });

  // Compile Children Elements for the Document Body
  const childrenElements: any[] = [
    // Report Title Header Block
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 100 },
      children: [
        new TextRun({
          text: "RESEARCH PAPERS SYNTHESIS REPORT",
          bold: true,
          size: 32, // 16pt
          font: "Arial",
          color: "1E293B",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [
        new TextRun({
          text: `Generated on ${new Date().toLocaleDateString()} | Total Papers: ${papers.length}`,
          color: "64748B",
          font: "Arial",
          size: 20, // 10pt
        }),
      ],
    }),

    // Section 1 Heading
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 200, after: 200 },
      children: [
        new TextRun({
          text: "1. Systematic Summary Table",
          bold: true,
          color: "4F46E5", // Indigo header
          font: "Arial",
          size: 24, // 12pt
        }),
      ],
    }),

    // Insert Table
    papersTable,

    // Spacing
    new Paragraph({ spacing: { before: 400 } }),
  ];

  // Add Section 2 for Charts if present
  if (charts.metricChart || charts.timelineChart) {
    childrenElements.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 300, after: 200 },
        children: [
          new TextRun({
            text: "2. Visualized Analysis & Metrics",
            bold: true,
            color: "4F46E5",
            font: "Arial",
            size: 24,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 300 },
        children: [
          new TextRun({
            text: "The graphs below illustrate quantitative performance indicators and publication timelines compiled from the analyzed papers.",
            italics: true,
            color: "475569",
            font: "Arial",
            size: 22,
          }),
        ],
      })
    );

    // Embed Quantitative Metric Chart
    if (charts.metricChart) {
      try {
        const imgBuffer = base64ToArrayBuffer(charts.metricChart);
        childrenElements.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 100 },
            children: [
              new ImageRun({
                data: new Uint8Array(imgBuffer),
                transformation: {
                  width: 540,
                  height: 280,
                },
              } as any),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
            children: [
              new TextRun({
                text: "Figure 1: Comparative Evaluation of Key Metrics across Research Papers",
                bold: true,
                size: 18,
                font: "Arial",
                color: "64748B",
              }),
            ],
          })
        );
      } catch (err) {
        console.error("Failed to embed metric chart into Word document:", err);
      }
    }

    // Embed Publication Timeline Chart
    if (charts.timelineChart) {
      try {
        const imgBuffer = base64ToArrayBuffer(charts.timelineChart);
        childrenElements.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 100 },
            children: [
              new ImageRun({
                data: new Uint8Array(imgBuffer),
                transformation: {
                  width: 540,
                  height: 280,
                },
              } as any),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
            children: [
              new TextRun({
                text: "Figure 2: Distribution of Papers by Year of Publication",
                bold: true,
                size: 18,
                font: "Arial",
                color: "64748B",
              }),
            ],
          })
        );
      } catch (err) {
        console.error("Failed to embed timeline chart into Word document:", err);
      }
    }
  }

  // Create the Word Document
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440,    // 1 inch in twentieths of a point (dxa)
              bottom: 1440,
              left: 1440,
              right: 1440,
            }
          }
        },
        children: childrenElements,
      },
    ],
  });

  // Pack the document and trigger the browser download
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.href = url;
  link.download = `Research_Papers_Synthesis_${new Date().toISOString().slice(0, 10)}.docx`;
  
  document.body.appendChild(link);
  link.click();
  
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Helper to create a styled table cell for headers
 */
function createHeaderCell(text: string, widthPercent: number): TableCell {
  return new TableCell({
    width: {
      size: widthPercent,
      type: WidthType.PERCENTAGE,
    },
    shading: {
      fill: "4F46E5", // Beautiful Indigo header background
    },
    margins: {
      top: 140, // padding (dxa)
      bottom: 140,
      left: 140,
      right: 140,
    },
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text,
            bold: true,
            color: "FFFFFF",
            font: "Arial",
            size: 20, // 10pt
          }),
        ],
      }),
    ],
  });
}

/**
 * Helper to create a styled table data cell
 */
function createDataCell(
  text: string,
  bgColor: string,
  isTitle: boolean = false,
  alignment: any = AlignmentType.LEFT
): TableCell {
  return new TableCell({
    shading: {
      fill: bgColor,
    },
    margins: {
      top: 120,
      bottom: 120,
      left: 120,
      right: 120,
    },
    children: [
      new Paragraph({
        alignment,
        children: [
          new TextRun({
            text,
            bold: isTitle,
            color: isTitle ? "1E293B" : "334155",
            font: "Arial",
            size: 18, // 9pt
          }),
        ],
      }),
    ],
  });
}
