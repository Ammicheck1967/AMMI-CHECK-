#!/usr/bin/env tsx
/**
 * CLI: Convert a .pptx file to Markdown
 *
 * Usage:
 *   npx tsx scripts/pptx-to-md.ts <input.pptx> [output.md] [options]
 *
 * Options:
 *   --no-slide-numbers   Omit <!-- Slide N --> comments
 *   --no-notes           Omit speaker notes
 *   --title-level=N      Heading level for slide titles (1–3, default 2)
 *
 * Examples:
 *   npx tsx scripts/pptx-to-md.ts presentation.pptx
 *   npx tsx scripts/pptx-to-md.ts presentation.pptx output.md --no-notes
 *   npm run convert-ppt -- presentation.pptx output.md
 */

import * as fs from 'fs';
import * as path from 'path';
import JSZip from 'jszip';

// ── Inline types (no import from src to keep script self-contained) ─────────

interface SlideContent {
  slideNumber: number;
  title: string;
  subtitles: string[];
  body: string[];
  notes: string;
}

interface ConvertOptions {
  includeSlideNumbers: boolean;
  includeNotes: boolean;
  titleLevel: number;
}

// ── XML parsing helpers ──────────────────────────────────────────────────────

// (?=[> /]) prevents matching <a:tint>, <a:tr>, <a:tc> etc.
// [^<]* captures plain text only so gradient-fill XML inside <a:rPr> can't bleed in.
const A_T_RE = /<a:t(?=[> /])[^>]*>([^<]*)<\/a:t>/g;

function extractText(xml: string): string {
  let out = '';
  let m: RegExpExecArray | null;
  A_T_RE.lastIndex = 0;
  while ((m = A_T_RE.exec(xml)) !== null) out += m[1];
  return out
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

function parseParagraphs(xml: string): string[] {
  const paragraphs: string[] = [];
  const pBlocks = xml.match(/<a:p[\s>][\s\S]*?<\/a:p>/g) ?? [];

  for (const p of pBlocks) {
    const runs = p.match(/<a:r[\s>][\s\S]*?<\/a:r>/g) ?? [];
    const text = (runs.length ? runs.map(r => extractText(r)).join('') : extractText(p)).trim();
    if (text) paragraphs.push(text);
  }
  return paragraphs;
}

function getListLevel(pXml: string): number {
  const m = pXml.match(/<a:pPr[^>]*\blvl="(\d+)"/);
  return m ? parseInt(m[1], 10) : 0;
}

function parseSlide(xml: string, slideNumber: number): SlideContent {
  const shapes = xml.match(/<p:sp[\s>][\s\S]*?<\/p:sp>/g) ?? [];
  let title = '';
  const subtitles: string[] = [];
  const body: string[] = [];

  for (const shape of shapes) {
    if (/<p:nvSpPr[\s\S]*?<p:nvPr[\s\S]*?hidden="1"/.test(shape)) continue;

    const isTitle = /<p:ph[^>]*(type="(title|ctrTitle)")/.test(shape);
    const isSubtitle = /<p:ph[^>]*type="subTitle"/.test(shape);
    const paragraphs = parseParagraphs(shape);
    if (!paragraphs.length) continue;

    if (isTitle) {
      title = title || paragraphs.join(' ');
    } else if (isSubtitle) {
      subtitles.push(...paragraphs);
    } else {
      const txBody = shape.match(/<p:txBody[\s\S]*?<\/p:txBody>/)?.[0] ?? '';
      const pBlocks = txBody.match(/<a:p[\s>][\s\S]*?<\/a:p>/g) ?? [];
      for (const p of pBlocks) {
        const text = parseParagraphs(p)[0];
        if (!text) continue;
        const lvl = getListLevel(p);
        body.push('  '.repeat(lvl) + '- ' + text);
      }
    }
  }

  return { slideNumber, title, subtitles, body, notes: '' };
}

async function fetchNotes(zip: JSZip, slideNumber: number): Promise<string> {
  const p = `ppt/notesSlides/notesSlide${slideNumber}.xml`;
  if (!zip.files[p]) return '';
  const xml = await zip.files[p].async('string');
  const shapes = xml.match(/<p:sp[\s>][\s\S]*?<\/p:sp>/g) ?? [];
  const lines: string[] = [];
  for (const s of shapes) {
    if (/<p:ph[^>]*type="sldImg"/.test(s)) continue;
    lines.push(...parseParagraphs(s));
  }
  return lines.join('\n');
}

async function extractSlides(buf: Buffer): Promise<SlideContent[]> {
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => {
      const n = (s: string) => parseInt(s.match(/\d+/)![0], 10);
      return n(a) - n(b);
    });

  const slides: SlideContent[] = [];
  for (let i = 0; i < slideFiles.length; i++) {
    const xml = await zip.files[slideFiles[i]].async('string');
    const slide = parseSlide(xml, i + 1);
    slide.notes = await fetchNotes(zip, i + 1);
    slides.push(slide);
  }
  return slides;
}

function slidesToMarkdown(slides: SlideContent[], opts: ConvertOptions): string {
  const h = '#'.repeat(opts.titleLevel);
  const lines: string[] = [];

  for (const s of slides) {
    if (opts.includeSlideNumbers) lines.push(`<!-- Slide ${s.slideNumber} -->`);

    if (s.title) lines.push(`${h} ${s.title}`, '');

    for (const sub of s.subtitles) lines.push(`### ${sub}`, '');

    for (const b of s.body) lines.push(b);
    if (s.body.length) lines.push('');

    if (opts.includeNotes && s.notes.trim()) {
      lines.push('> **Notes:**');
      for (const n of s.notes.split('\n').filter(Boolean)) lines.push(`> ${n}`);
      lines.push('');
    }

    lines.push('---', '');
  }
  return lines.join('\n');
}

// ── CLI entry point ──────────────────────────────────────────────────────────

const args = process.argv.slice(2);

if (!args.length || args[0] === '--help' || args[0] === '-h') {
  console.log(`
Usage: npx tsx scripts/pptx-to-md.ts <input.pptx> [output.md] [options]

Options:
  --no-slide-numbers   Omit <!-- Slide N --> comments
  --no-notes           Omit speaker notes
  --title-level=N      Heading level for slide titles (1–3, default 2)
  `);
  process.exit(0);
}

// Parse positional args and flags
const flags = args.filter(a => a.startsWith('--'));
const positional = args.filter(a => !a.startsWith('--'));

const inputPath = positional[0];
const outputPath = positional[1];

const opts: ConvertOptions = {
  includeSlideNumbers: !flags.includes('--no-slide-numbers'),
  includeNotes: !flags.includes('--no-notes'),
  titleLevel: (() => {
    const f = flags.find(f => f.startsWith('--title-level='));
    return f ? parseInt(f.split('=')[1], 10) : 2;
  })(),
};

if (!inputPath) {
  console.error('Error: No input file specified.');
  process.exit(1);
}

if (!fs.existsSync(inputPath)) {
  console.error(`Error: File not found: ${inputPath}`);
  process.exit(1);
}

const ext = path.extname(inputPath).toLowerCase();
if (ext !== '.pptx') {
  console.error(`Error: Only .pptx files are supported (got ${ext}).`);
  console.error('Tip: Convert .ppt to .pptx first using LibreOffice or MS PowerPoint.');
  process.exit(1);
}

(async () => {
  try {
    const buf = fs.readFileSync(inputPath);
    console.log(`Reading: ${inputPath}`);
    const slides = await extractSlides(buf);
    console.log(`Found ${slides.length} slide(s).`);

    const markdown = slidesToMarkdown(slides, opts);

    const dest = outputPath ?? path.join(
      path.dirname(inputPath),
      path.basename(inputPath, '.pptx') + '.md',
    );

    fs.writeFileSync(dest, markdown, 'utf8');
    console.log(`Saved:   ${dest}`);
  } catch (err) {
    console.error('Conversion failed:', (err as Error).message);
    process.exit(1);
  }
})();
