import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { 
  Document, 
  Packer, 
  Paragraph, 
  TextRun, 
  HeadingLevel, 
  Table, 
  TableRow, 
  TableCell, 
  WidthType,
  BorderStyle,
  AlignmentType
} from 'docx';
import { saveAs } from 'file-saver';

// Extend jsPDF with autotable types
declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
  }
}

export interface ExportData {
  inputText: string;
  translatedText: string;
  fidelityScore: string;
  alignmentMatrix: Array<{
    point: string;
    description: string;
    anchor: string;
    bibleText: string;
    isWarning?: boolean;
    warningMsg?: string;
  }>;
  plagiarism?: {
    score: number;
    matches: Array<{ segment: string; source: string; similarity: string; author: string }>;
  };
  footnotes?: {
    complianceScore: number;
    styleFound: string;
    warnings: Array<{ citation: string; issue: string; suggestion: string }>;
    sourcesVerified: Array<{ name: string; status: string; type: string }>;
  };
}

export async function exportToPDF(data: ExportData) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Title
  doc.setFontSize(22);
  doc.setTextColor(26, 71, 49); // Fortress AI Primary Greenish
  doc.text('AMMI CHECK (两刃的‘剑’) - 分析报告', 20, 20);

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`生成时间: ${new Date().toLocaleString()}`, 20, 28);

  // Content Selections
  doc.setFontSize(14);
  doc.setTextColor(0);
  doc.text('报告概览', 20, 40);
  doc.setFontSize(10);
  doc.text(`忠实度 (Fidelity): ${data.fidelityScore}`, 20, 48);
  if (data.plagiarism) doc.text(`原创真实度 (Uniqueness): ${data.plagiarism.score}%`, 20, 53);
  if (data.footnotes) doc.text(`引注合规性 (Footnotes): ${data.footnotes.complianceScore}%`, 20, 58);

  let currentY = 70;

  // Analysis Result Table
  doc.setFontSize(14);
  doc.text('1. 释经与神学对齐分析', 20, currentY);
  
  const tableData = data.alignmentMatrix.map(row => [
    row.point,
    row.isWarning ? `[检测异常] ${row.description}\n(建议: ${row.warningMsg})` : row.description,
    `${row.anchor}\n${row.bibleText}`
  ]);

  doc.autoTable({
    startY: currentY + 10,
    head: [['讲章要点', '描述 / 分析', '圣经锚点']],
    body: tableData,
    theme: 'grid',
    headStyles: { fillStyle: [26, 71, 49] },
    styles: { font: 'helvetica', fontSize: 9 },
    didDrawCell: (dataCell: any) => {
      if (dataCell.column.index === 1 && dataCell.cell.raw.includes('[检测异常]')) {
        // Unfortunately autoTable doesn't support complex per-line color easily in text string
        // but we prefix it to be clear.
      }
    }
  });

  currentY = (doc as any).lastAutoTable.finalY + 20;

  // Plagiarism Section
  if (data.plagiarism && data.plagiarism.matches.length > 0) {
    if (currentY > 250) { doc.addPage(); currentY = 20; }
    doc.setFontSize(14);
    doc.text('2. 真实度 (查重) 检测', 20, currentY);
    
    const plagiarismData = data.plagiarism.matches.map(m => [
      `[涉及片段] ${m.segment}`,
      `(建议: 增加对 ${m.author} - ${m.source} 的引用)`,
      m.similarity
    ]);

    doc.autoTable({
      startY: currentY + 10,
      head: [['检测内容', '修订建议', '相似度']],
      body: plagiarismData,
      theme: 'grid',
      styles: { fontSize: 8 },
    });
    currentY = (doc as any).lastAutoTable.finalY + 20;
  }

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(150);
  doc.text('AMMI CHECK (两刃的‘剑’) @ 2026 - 守护真理的纯正', pageWidth / 2, 285, { align: 'center' });

  doc.save(`Ammi_Check_Report_${Date.now()}.pdf`);
}

export async function exportToDocx(data: ExportData) {
  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            text: "AMMI CHECK (两刃的‘剑’) 分析报告",
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            text: `生成日期: ${new Date().toLocaleString()}`,
            alignment: AlignmentType.RIGHT,
          }),
          new Paragraph({ text: "" }),

          new Paragraph({
            text: "1. 释经与神学对齐分析",
            heading: HeadingLevel.HEADING_2,
          }),
          
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "讲章要点", bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "释经分析", bold: true })] })] }),
                  new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "圣经锚点", bold: true })] })] }),
                ],
              }),
              ...data.alignmentMatrix.map(row => 
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph(row.point)] }),
                    new TableCell({ 
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({
                              text: row.isWarning ? `检测异常: ${row.description}` : row.description,
                              color: row.isWarning ? "FF0000" : "000000",
                              bold: row.isWarning
                            }),
                            ...(row.isWarning ? [
                              new TextRun({ text: `\n(${row.warningMsg})`, italics: true, color: "555555", size: 18 })
                            ] : [])
                          ]
                        })
                      ] 
                    }),
                    new TableCell({ 
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({ text: row.anchor, bold: true }),
                            new TextRun({ text: `\n${row.bibleText}`, italics: true })
                          ]
                        })
                      ] 
                    }),
                  ],
                })
              )
            ],
          }),

          new Paragraph({ text: "" }),
          
          ...(data.plagiarism && data.plagiarism.matches.length > 0 ? [
            new Paragraph({
              text: "2. 真实度检测 (原创度)",
              heading: HeadingLevel.HEADING_2,
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "检测片段", bold: true })] })] }),
                    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "建议/来源", bold: true })] })] }),
                  ]
                }),
                ...data.plagiarism.matches.map(m => new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: m.segment, color: "FF0000" })] })] }),
                    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: `(${m.author} - ${m.source})`, italics: true })] })] }),
                  ]
                }))
              ]
            })
          ] : []),

          new Paragraph({ text: "" }),
          new Paragraph({
            text: "守护真理的纯正 —— AMMI CHECK (两刃的‘剑’)",
            alignment: AlignmentType.CENTER,
          })
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Ammi_Check_Report_${Date.now()}.docx`);
}
