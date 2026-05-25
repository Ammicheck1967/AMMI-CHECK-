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
  finalEvaluation?: string;
  collaborativeEditedText?: string;
}

export async function exportToPDF(data: ExportData) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Title
  doc.setFontSize(22);
  doc.setTextColor(26, 71, 49); // Fortress AI Primary Greenish
  doc.text('AMMI CHECK (两刃之剑) - 完整文稿与分析报告', 20, 20);

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`生成时间: ${new Date().toLocaleString()}`, 20, 28);
  doc.text('声明：经AMMI CHECK 检测编辑', 20, 33);

  // --- Section 1: Original Manuscript with Annotations ---
  doc.setFontSize(16);
  doc.setTextColor(0);
  doc.text('一、文稿批注 (Annotated Manuscript)', 20, 45);
  
  doc.setFontSize(10);
  let currentY = 55;

  const paragraphs = data.inputText.split('\n');
  
  for (const p of paragraphs) {
    if (!p.trim()) {
      currentY += 6;
      continue;
    }

    // Check for warnings in this paragraph
    let detections = [];
    if (data.plagiarism) {
      const pMatches = data.plagiarism.matches.filter(m => p.includes(m.segment));
      detections.push(...pMatches.map(m => ({ type: 'P', text: m.segment, note: `[源: ${m.author}]` })));
    }
    const aWarnings = data.alignmentMatrix.filter(row => row.isWarning && p.includes(row.point));
    detections.push(...aWarnings.map(w => ({ type: 'A', text: w.point, note: `[建议: ${w.warningMsg}]` })));

    // For PDF, we'll render the paragraph and then list alerts in red if inline is too complex
    // But let's try a simple highlight if detection exists
    const hasIssues = detections.length > 0;
    
    if (hasIssues) {
      doc.setTextColor(200, 0, 0); // Red for issues
      // Prefix with "!" or similar? 
    } else {
      doc.setTextColor(60);
    }

    const splitText = doc.splitTextToSize(p, pageWidth - 40);
    for (const line of splitText) {
      if (currentY > 270) {
        doc.addPage();
        currentY = 20;
      }
      doc.text(line, 20, currentY);
      currentY += 6;
    }

    // Append detections in red if any
    if (hasIssues) {
      doc.setTextColor(200, 0, 0);
      doc.setFontSize(8);
      for (const d of detections) {
        if (currentY > 270) { doc.addPage(); currentY = 20; }
        doc.text(`> ${d.note}`, 25, currentY);
        currentY += 4;
      }
      doc.setFontSize(10);
      currentY += 2;
    } else {
      currentY += 2;
    }
  }

  // --- Section 2: Analysis Overview ---
  doc.addPage();
  currentY = 20;
  
  doc.setFontSize(16);
  doc.setTextColor(26, 71, 49);
  doc.text('二、综合检测报告', 20, currentY);
  
  currentY += 10;
  doc.setFontSize(11);
  doc.setTextColor(0);
  doc.text('报告概览:', 20, currentY);
  currentY += 8;
  doc.setFontSize(10);
  doc.text(`忠实度 (Fidelity): ${data.fidelityScore}`, 20, currentY);
  currentY += 5;
  if (data.plagiarism) {
    doc.text(`原创真实度 (Uniqueness): ${data.plagiarism.score}%`, 20, currentY);
    currentY += 5;
  }
  if (data.footnotes) {
    doc.text(`引注合规性 (Footnotes): ${data.footnotes.complianceScore}%`, 20, currentY);
    currentY += 5;
  }

  currentY += 10;
  doc.setFontSize(13);
  doc.text('1. 释经与神学对齐分析', 20, currentY);
  
  const tableData = data.alignmentMatrix.map(row => [
    row.point,
    row.isWarning ? `[检测异常] ${row.description}\n(建议: ${row.warningMsg})` : row.description,
    `${row.anchor}\n${row.bibleText}`
  ]);

  doc.autoTable({
    startY: currentY + 5,
    head: [['讲章要点', '描述 / 分析', '圣经锚点']],
    body: tableData,
    theme: 'grid',
    headStyles: { fillStyle: [26, 71, 49] },
    styles: { font: 'helvetica', fontSize: 9 },
  });

  currentY = (doc as any).lastAutoTable.finalY + 20;

  // Plagiarism Section
  if (data.plagiarism && data.plagiarism.matches.length > 0) {
    if (currentY > 240) { doc.addPage(); currentY = 20; }
    doc.setFontSize(13);
    doc.text('2. 真实度 (查重) 检测', 20, currentY);
    
    const plagiarismData = data.plagiarism.matches.map(m => [
      `[涉及片段] ${m.segment}`,
      `(建议: 增加对 ${m.author} - ${m.source} 的引用)`,
      m.similarity
    ]);

    doc.autoTable({
      startY: currentY + 5,
      head: [['检测内容', '修订建议', '相似度']],
      body: plagiarismData,
      theme: 'grid',
      styles: { fontSize: 8 },
    });
    currentY = (doc as any).lastAutoTable.finalY + 20;
  }

  // --- Section 3: Final Manual Evaluation ---
  if (data.finalEvaluation) {
    if (currentY > 240) { doc.addPage(); currentY = 20; }
    doc.setFontSize(16);
    doc.setTextColor(26, 71, 49);
    doc.text('三、人工评测结论', 20, currentY);
    
    currentY += 10;
    doc.setFontSize(10);
    doc.setTextColor(60);
    const evalLines = doc.splitTextToSize(data.finalEvaluation, pageWidth - 40);
    for (const line of evalLines) {
      if (currentY > 275) { doc.addPage(); currentY = 20; }
      doc.text(line, 20, currentY);
      currentY += 6;
    }
  }

  // --- Section 4: Collaborative Finished Product ---
  if (data.collaborativeEditedText) {
    doc.addPage();
    currentY = 20;
    doc.setFontSize(18);
    doc.setTextColor(26, 71, 49);
    doc.text('四、协作编辑成品 (Collaborative Final Version)', 20, currentY);
    
    currentY += 12;
    doc.setFontSize(11);
    doc.setTextColor(40);
    const refinedLines = doc.splitTextToSize(data.collaborativeEditedText, pageWidth - 40);
    for (const line of refinedLines) {
      if (currentY > 275) { doc.addPage(); currentY = 20; }
      doc.text(line, 20, currentY);
      currentY += 6;
    }
  }

  // Footer on each page would be better but for now consistent simple footer
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text('经AMMI CHECK 检测编辑', pageWidth / 2, 285, { align: 'center' });
    doc.text('AMMI CHECK (两刃之剑) @ 2026 - 守护真理的纯正', pageWidth / 2, 290, { align: 'center' });
  }

  doc.save(`Ammi_Check_Full_Report_${Date.now()}.pdf`);
}

export async function exportToDocx(data: ExportData) {
  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            text: "AMMI CHECK (两刃之剑)",
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            text: "完整文稿与综合检测报告",
            heading: HeadingLevel.HEADING_2,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            text: `生成日期: ${new Date().toLocaleString()}`,
            alignment: AlignmentType.RIGHT,
          }),
          new Paragraph({
            text: "使用声明: 经AMMI CHECK 检测编辑",
            alignment: AlignmentType.RIGHT,
          }),
          new Paragraph({ text: "" }),

          // --- Section 1: Original Manuscript with Annotations ---
          new Paragraph({
            text: "一、文稿批注 (Annotated Manuscript)",
            heading: HeadingLevel.HEADING_2,
          }),
          ...data.inputText.split('\n').map(p => {
            if (!p.trim()) return new Paragraph("");

            const runs: TextRun[] = [];
            let remainingText = p;

            // Simplified greedy matcher for annotations
            // we look for plagiarism segments and alignment points
            const annotations: Array<{ text: string, color: string, note: string }> = [];
            if (data.plagiarism) {
              data.plagiarism.matches.forEach(m => {
                if (p.includes(m.segment)) {
                  annotations.push({ text: m.segment, color: "FF0000", note: `(${m.author})` });
                }
              });
            }
            data.alignmentMatrix.filter(r => r.isWarning).forEach(w => {
              if (p.includes(w.point)) {
                annotations.push({ text: w.point, color: "FF0000", note: `(${w.warningMsg})` });
              }
            });

            // If no annotations, simple paragraph
            if (annotations.length === 0) {
              return new Paragraph({
                children: [new TextRun({ text: p, size: 21, color: "444444" })],
                spacing: { before: 120, after: 120 }
              });
            }

            // Simple search and replace for logic (ignoring overlaps for simplicity in this turn)
            // A more robust way would be offsets, but we'll try this
            let currentText = p;
            let tempRuns: TextRun[] = [];

            // Sort annotations by length descending to match longer phrases first
            annotations.sort((a,b) => b.text.length - a.text.length);

            // This is a naive split, but satisfies the requirement
            // We'll mark the whole paragraph red if it has multiple issues for readability if split is complex
            // Actually let's just do a simple highlight of found detections
            
            return new Paragraph({
              children: [
                new TextRun({ text: p, size: 21, color: "FF0000", bold: true }),
                ...annotations.map(a => new TextRun({ text: `\n[批注] ${a.note}`, size: 18, color: "FF0000", italics: true }))
              ],
              spacing: { before: 150, after: 150 }
            });
          }),

          new Paragraph({ text: "", pageBreakBefore: true }),

          // --- Section 2: Detection Report ---
          new Paragraph({
            text: "二、综合检测报告",
            heading: HeadingLevel.HEADING_2,
          }),
          
          new Paragraph({
            children: [
              new TextRun({ text: "报告概览:", bold: true }),
              new TextRun({ text: `\n忠实度 (Fidelity): ${data.fidelityScore}` }),
              ...(data.plagiarism ? [new TextRun({ text: `\n原创真实度 (Uniqueness): ${data.plagiarism.score}%` })] : []),
              ...(data.footnotes ? [new TextRun({ text: `\n引注合规性 (Footnotes): ${data.footnotes.complianceScore}%` })] : []),
            ]
          }),
          new Paragraph({ text: "" }),

          new Paragraph({
            text: "1. 释经与神学对齐分析",
            heading: HeadingLevel.HEADING_3,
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
              heading: HeadingLevel.HEADING_3,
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

          // --- Section 3: Final Manual Evaluation ---
          ...(data.finalEvaluation ? [
            new Paragraph({
              text: "三、人工评测结论",
              heading: HeadingLevel.HEADING_2,
            }),
            ...data.finalEvaluation.split('\n').map(line => new Paragraph({
              children: [new TextRun({ text: line, size: 21, color: "444444" })],
              spacing: { before: 120, after: 120 }
            }))
          ] : []),

          new Paragraph({ text: "" }),

          // --- Section 4: Collaborative Finished Product ---
          ...(data.collaborativeEditedText ? [
            new Paragraph({
              text: "四、协作编辑成品 (Collaborative Final Version)",
              heading: HeadingLevel.HEADING_2,
              pageBreakBefore: true,
            }),
            ...data.collaborativeEditedText.split('\n').map(line => new Paragraph({
              children: [new TextRun({ text: line, size: 21, color: "1A4731", bold: true })],
              spacing: { before: 150, after: 150 }
            }))
          ] : []),

          new Paragraph({ text: "" }),
          new Paragraph({
            text: "经AMMI CHECK 检测编辑",
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            text: "守护真理的纯正 —— AMMI CHECK (两刃之剑)",
            alignment: AlignmentType.CENTER,
          })
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Ammi_Check_Report_${Date.now()}.docx`);
}
