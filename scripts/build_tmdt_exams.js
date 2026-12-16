import fs from 'node:fs';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const PDF_PATH = 'C:/Users/LEVUHA/Downloads/[EduQuiz]_Cơ_sở_công_nghệ_của_thương_mại_điện_tử.pdf';
const JAVA_PDF_PATH = 'C:/Users/LEVUHA/Downloads/[EduQuiz]_Công_nghệ_Java_cho_thiết_bị_phi_máy_tính.pdf';
const MD_PATH = 'C:/Users/LEVUHA/Downloads/onthi_TMDT_165.md';

const SUBJECT_PDF = 'Cơ sở công nghệ của thương mại điện tử (140 câu)';
const SUBJECT_JAVA = 'Công nghệ Java cho thiết bị phi máy tính (170 câu)';
const SUBJECT_MD = 'Tổng hợp đề ôn TMDT (165 câu)';

function cleanVietnamese(text) {
  if (!text) return '';
  let s = text.normalize('NFC');

  for (let iter = 0; iter < 8; iter++) {
    s = s.replace(/([a-zA-ZàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđĐ])\s+([àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ])/g, '$1$2');
    s = s.replace(/([àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ])\s+([a-zA-ZàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđĐ])/g, '$1$2');
    s = s.replace(/\b([b-df-hj-np-tv-zđĐ])\s+([a-zàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ])/gi, '$1$2');
    s = s.replace(/([a-zàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ])\s+([cghkmnptx])\b/gi, '$1$2');
    s = s.replace(/([a-zàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ])\s+(ng|nh|ch|th|tr|ph|kh|gh|gi)\b/gi, '$1$2');
  }

  s = s.replace(/\s+/g, ' ').trim();
  if (s.length > 0) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

function parseMarkdownExam(filePath, subject) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const questions = [];

  let current = null;
  let lastOptionIdx = -1;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Match question header: **Câu 1** *(PDF - Câu 1)*: ...  or **Câu 141** ...: ...
    const qMatch = line.match(/^\*\*Câu\s+(\d+)\*\*(?:\s*\*?\([^)]*\)\*?)?\s*:\s*(.+)$/);
    if (qMatch) {
      if (current) questions.push(current);
      current = {
        id: questions.length + 1,
        q: qMatch[2].trim(),
        a: [],
        c: -1,
        subject,
      };
      lastOptionIdx = -1;
      continue;
    }

    if (!current) continue;

    // Match option: * **B.** text  OR  **A.** text
    const optMatch = line.match(/^(\*\s*)?\*\*([A-F])\.\*\*\s*(.+)$/);
    if (optMatch) {
      const isCorrect = Boolean(optMatch[1]);
      const optText = optMatch[3].trim();
      const idx = current.a.length;
      current.a.push(optText);
      if (isCorrect) current.c = idx;
      lastOptionIdx = idx;
      continue;
    }

    // Continuation line
    if (lastOptionIdx >= 0) {
      current.a[lastOptionIdx] += ' ' + line;
    } else {
      current.q += ' ' + line;
    }
  }

  if (current) questions.push(current);
  return questions;
}

async function extractPdfLines(filePath) {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const allLines = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();

    // Group items by Y coordinate (within tolerance 2)
    const rows = [];
    for (const item of tc.items) {
      if (!item.str) continue;
      const y = Math.round(item.transform[5] / 2) * 2;
      const x = item.transform[4];
      const fontSize = Math.abs(item.transform[0]) || 10;
      let row = rows.find(r => Math.abs(r.y - y) <= 2);
      if (!row) {
        row = { y, items: [] };
        rows.push(row);
      }
      row.items.push({ x, width: item.width || 0, fontSize, str: item.str });
    }

    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = null;
      for (const it of row.items) {
        const gapThreshold = Math.max(1.8, it.fontSize * 0.18);
        if (prevEnd !== null && (it.x - prevEnd) > gapThreshold && !line.endsWith(' ') && !it.str.startsWith(' ')) {
          line += ' ';
        }
        line += it.str;
        prevEnd = it.x + it.width;
      }
      const cleaned = line.normalize('NFC').replace(/\s+/g, ' ').trim();
      if (cleaned) allLines.push(cleaned);
    }
  }
  return allLines;
}

async function parsePdfExam(filePath, subject) {
  const rawLines = await extractPdfLines(filePath);
  const lines = [];
  let skipGuide = false;
  let reachedEnd = false;

  for (const clean of rawLines) {
    if (reachedEnd) break;

    // Stop at end-of-exam marker
    if (/^(-\s*){3,}H\s*Ế\s*T(\s*-){3,}/i.test(clean) || /^Quét mã QR để làm bài/i.test(clean)) {
      reachedEnd = true;
      break;
    }

    // Skip headers/footers
    if (/^Nền tảng tạo đề/i.test(clean)) continue;
    if (/^Quét luyện đề/i.test(clean)) continue;
    if (/^s1\.eduquiz\.vn/i.test(clean)) continue;
    if (/^ĐẠI HỌC KINH DOANH/i.test(clean)) continue;
    if (/^NỘI$/i.test(clean)) continue;
    if (/^KỲ THI KẾT THÚC/i.test(clean)) continue;
    if (/^CƠ SỞ CÔNG NGHỆ/i.test(clean)) continue;
    if (/^CÔNG NGHỆ JAVA CHO THIẾT BỊ PHI MÁY TÍNH/i.test(clean)) continue;
    if (/^Học phần:/i.test(clean)) continue;
    if (/^Họ và tên sinh viên:/i.test(clean)) continue;
    if (/^Lớp \/ Ngành:/i.test(clean)) continue;
    if (/^PHẦN \d+$/i.test(clean)) continue;
    if (/^-?\s*eduquiz\.vn\s*Trang \d+/i.test(clean)) continue;
    if (/^Bản cấp riêng cho:/i.test(clean)) continue;

    if (/^HƯỚNG DẪN GIẢI CHI TIẾT:/i.test(clean)) {
      skipGuide = true;
      continue;
    }

    if (/^Câu\s+\d+\s*:/i.test(clean)) {
      skipGuide = false;
    }

    if (skipGuide) continue;
    lines.push(clean);
  }

  // Now parse questions and options
  const questions = [];
  let current = null;
  let lastOptIdx = -1;

  for (const line of lines) {

    const qMatch = line.match(/^Câu\s+(\d+)\s*:\s*(.*)$/i);
    if (qMatch) {
      if (current) questions.push(current);
      current = {
        id: questions.length + 1,
        q: qMatch[2].trim(),
        a: [],
        c: -1,
        subject,
      };
      lastOptIdx = -1;
      continue;
    }

    if (!current) continue;

    // Split inline multiple options if a line contains e.g. "A. foo B. bar" or "* C. baz D. qux"
    const optRegex = /(?:^|\s)(\*?\s*[A-D])\.\s+/g;
    const matches = [...line.matchAll(optRegex)];
    if (matches.length > 0 && (matches[0].index === 0 || line.slice(0, matches[0].index).trim() === '')) {
      for (let i = 0; i < matches.length; i++) {
        const m = matches[i];
        const marker = m[1].trim();
        const isCorrect = marker.startsWith('*');
        const start = m.index + m[0].length;
        const end = i + 1 < matches.length ? matches[i + 1].index : line.length;
        const optText = line.slice(start, end).trim();
        const idx = current.a.length;
        current.a.push(optText);
        if (isCorrect) current.c = idx;
        lastOptIdx = idx;
      }
      continue;
    }

    if (lastOptIdx >= 0) {
      current.a[lastOptIdx] += ' ' + line;
    } else {
      current.q += (current.q ? '\n' : '') + line;
    }
  }

  if (current) questions.push(current);
  return questions;
}

async function main() {
  const mdQuestions = parseMarkdownExam(MD_PATH, SUBJECT_MD);
  const pdfQuestions = await parsePdfExam(PDF_PATH, SUBJECT_PDF);
  const javaQuestions = await parsePdfExam(JAVA_PDF_PATH, SUBJECT_JAVA);

  console.log(`MD parsed: ${mdQuestions.length} questions`);
  console.log(`PDF parsed: ${pdfQuestions.length} questions`);
  console.log(`Java PDF parsed: ${javaQuestions.length} questions`);

  const validate = (label, list) => {
    const bad = list.filter(q => !q.q || q.a.length < 2 || q.c < 0 || q.c >= q.a.length);
    console.log(`${label} invalid count: ${bad.length}`);
    if (bad.length > 0) {
      console.log('First 3 invalid:', JSON.stringify(bad.slice(0, 3), null, 2));
    }
  };

  validate('MD', mdQuestions);
  validate('PDF', pdfQuestions);
  validate('Java PDF', javaQuestions);

  console.log('Sample Java Q1:', JSON.stringify(javaQuestions[0], null, 2));
  console.log('Sample Java Q170:', JSON.stringify(javaQuestions[javaQuestions.length - 1], null, 2));

  const combined = [...pdfQuestions, ...mdQuestions, ...javaQuestions].map((q, idx) => ({
    ...q,
    id: idx + 1,
  }));

  fs.writeFileSync(
    'lib/default-exam.js',
    `export const DEFAULT_EXAM = ${JSON.stringify(combined, null, 2)};\n`,
    'utf8'
  );
  console.log(`Wrote ${combined.length} questions to lib/default-exam.js`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
