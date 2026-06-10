import JSZip from 'jszip';

export interface SlideContent {
  slideNumber: number;
  title: string;
  subtitles: string[];
  body: string[];
  notes: string;
}

export interface ConvertOptions {
  includeSlideNumbers?: boolean;
  includeNotes?: boolean;
  titleLevel?: 1 | 2 | 3;
}

// Match only real <a:t> text elements, not <a:tint>, <a:tr>, <a:tc> etc.
// (?=[> /]) ensures the char after 't' is '>', ' ', or '/' (self-close), not a letter.
// [^<]* captures plain text only — never XML tags — so <a:tint> inside <a:rPr>
// gradient fills cannot bleed into the captured content.
const A_T_RE = /<a:t(?=[> /])[^>]*>([^<]*)<\/a:t>/g;

function extractText(xml: string): string {
  let out = '';
  let m: RegExpExecArray | null;
  A_T_RE.lastIndex = 0;
  while ((m = A_T_RE.exec(xml)) !== null) {
    out += m[1];
  }
  return out
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

// Extract paragraphs from DrawingML XML (works via regex, no DOM dependency)
function parseParagraphs(xml: string): string[] {
  const paragraphs: string[] = [];
  const pBlocks = xml.match(/<a:p[\s>][\s\S]*?<\/a:p>/g) ?? [];

  for (const p of pBlocks) {
    const runs = p.match(/<a:r[\s>][\s\S]*?<\/a:r>/g) ?? [];
    const text = runs.length
      ? runs.map(r => extractText(r)).join('')
      : extractText(p);

    const trimmed = text.trim();
    if (trimmed) paragraphs.push(trimmed);
  }

  return paragraphs;
}

function isTitle(shapeXml: string): boolean {
  return /<p:ph[^>]*(type="(title|ctrTitle)")/.test(shapeXml);
}

function isSubtitle(shapeXml: string): boolean {
  return /<p:ph[^>]*type="subTitle"/.test(shapeXml);
}

// Detect list-level indentation from <a:pPr lvl="N">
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
    // Skip invisible / hidden shapes
    if (/<p:nvSpPr[\s\S]*?<p:nvPr[\s\S]*?hidden="1"/.test(shape)) continue;

    const paragraphs = parseParagraphs(shape);
    if (!paragraphs.length) continue;

    if (isTitle(shape)) {
      title = title || paragraphs.join(' ');
    } else if (isSubtitle(shape)) {
      subtitles.push(...paragraphs);
    } else {
      // Preserve indent levels as nested markdown bullets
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
  const path = `ppt/notesSlides/notesSlide${slideNumber}.xml`;
  if (!zip.files[path]) return '';
  const xml = await zip.files[path].async('string');
  // Notes body is inside <p:sp> that is NOT the slide image placeholder
  const shapes = xml.match(/<p:sp[\s>][\s\S]*?<\/p:sp>/g) ?? [];
  const lines: string[] = [];
  for (const s of shapes) {
    if (/<p:ph[^>]*type="sldImg"/.test(s)) continue; // skip slide thumbnail shape
    lines.push(...parseParagraphs(s));
  }
  return lines.join('\n');
}

// ─── Public API ────────────────────────────────────────────────────────────

export async function extractSlides(source: File | ArrayBuffer): Promise<SlideContent[]> {
  const buf = source instanceof File ? await source.arrayBuffer() : source;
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

export function slidesToMarkdown(slides: SlideContent[], opts: ConvertOptions = {}): string {
  const { includeSlideNumbers = true, includeNotes = true, titleLevel = 2 } = opts;
  const h = '#'.repeat(titleLevel);
  const lines: string[] = [];

  for (const s of slides) {
    if (includeSlideNumbers) lines.push(`<!-- Slide ${s.slideNumber} -->`);

    if (s.title) {
      lines.push(`${h} ${s.title}`, '');
    }

    for (const sub of s.subtitles) {
      lines.push(`### ${sub}`, '');
    }

    for (const b of s.body) {
      lines.push(b);
    }
    if (s.body.length) lines.push('');

    if (includeNotes && s.notes.trim()) {
      lines.push('> **Notes:**');
      for (const n of s.notes.split('\n').filter(Boolean)) {
        lines.push(`> ${n}`);
      }
      lines.push('');
    }

    lines.push('---', '');
  }

  return lines.join('\n');
}

export async function convertPptxToMarkdown(
  source: File | ArrayBuffer,
  opts?: ConvertOptions,
): Promise<string> {
  const slides = await extractSlides(source);
  return slidesToMarkdown(slides, opts);
}
