// Reads text out of a CV file in the browser. Nothing is uploaded: each reader
// is loaded only when that kind of file is chosen.

export const CV_ACCEPT = ".txt,.pdf,.doc,.docx,.png,.jpg,.jpeg,text/plain,application/pdf,image/png,image/jpeg";
export const MAX_CV_FILE_BYTES = 10 * 1024 * 1024;

const extension = (name) => name.toLowerCase().split(".").pop();

export function cvFileKind(file) {
  const ext = extension(file.name);
  if (ext === "txt" || file.type === "text/plain") return "text";
  if (ext === "pdf" || file.type === "application/pdf") return "pdf";
  if (ext === "docx") return "docx";
  if (ext === "doc") return "doc";
  if (["png", "jpg", "jpeg"].includes(ext) || file.type.startsWith("image/")) return "image";
  return "";
}

async function readPdf(file) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 10); n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    let text = "";
    for (const item of content.items) text += item.str + (item.hasEOL ? "\n" : " ");
    pages.push(text);
  }
  return pages.join("\n");
}

async function readDocx(file) {
  const mammoth = (await import("mammoth/mammoth.browser.js")).default;
  return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
}

async function readImage(file, onProgress) {
  const { recognize } = await import("tesseract.js");
  const result = await recognize(file, "eng", {
    logger: (m) => m.status === "recognizing text" && onProgress?.(Math.round(m.progress * 100)),
  });
  return result.data.text;
}

// Resolves to the CV text. Throws an Error with a message fit to show the user.
export async function readCvFile(file, onProgress) {
  const kind = cvFileKind(file);
  if (!kind) throw new Error("Choose a PDF, Word (.docx), image (.png or .jpg) or .txt file, or paste your CV below.");
  if (kind === "doc") throw new Error("Old .doc files can't be read. Save it as .docx or PDF, or paste your CV below.");
  if (file.size > MAX_CV_FILE_BYTES) throw new Error("That file is over 10 MB. Choose a smaller one, or paste your CV below.");
  let text;
  try {
    if (kind === "text") text = await file.text();
    else if (kind === "pdf") text = await readPdf(file);
    else if (kind === "docx") text = await readDocx(file);
    else text = await readImage(file, onProgress);
  } catch {
    throw new Error("Couldn't read that file. Try another one, or paste your CV below.");
  }
  text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 10) {
    throw new Error(
      kind === "pdf"
        ? "No text found. This PDF may be a scan: upload it as a .png or .jpg instead."
        : "No text found in that file. Try another one, or paste your CV below.",
    );
  }
  return text;
}
