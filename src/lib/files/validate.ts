import path from "path";
import { AppError } from "../errors";
import { FILE_TOO_LARGE_MESSAGE, MAX_FILE_BYTES } from "./limits";

export { MAX_FILE_BYTES } from "./limits";

const EXTENSION_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
  svg: "image/svg+xml",
  zip: "application/zip",
  ai: "application/postscript",
  eps: "application/postscript",
  psd: "image/vnd.adobe.photoshop",
  dwg: "application/acad",
  dxf: "image/vnd.dxf",
  skp: "application/vnd.sketchup.skp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
};

const PREVIEW_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]);

export function isPreviewable(mimeType: string) {
  return PREVIEW_MIME.has(mimeType);
}

export function validateUpload(input: { data: Buffer; filename: string; mimeType: string }) {
  const originalName = path.basename(input.filename || "").replace(/[\r\n"]/g, "");
  if (!originalName || originalName === "." || originalName === "..") {
    throw new AppError(400, "Choose a file to upload.");
  }
  if (input.data.length === 0) {
    throw new AppError(400, "That file is empty.");
  }
  if (input.data.length > MAX_FILE_BYTES) {
    throw new AppError(400, FILE_TOO_LARGE_MESSAGE);
  }
  const extension = originalName.includes(".")
    ? originalName.slice(originalName.lastIndexOf(".") + 1).toLowerCase()
    : "";
  const expected = EXTENSION_MIME[extension];
  if (!expected) {
    throw new AppError(
      400,
      "This file type isn’t allowed. Upload an image, PDF, or a production file such as ZIP, AI, or PSD.",
    );
  }
  const given = (input.mimeType || "").toLowerCase().split(";")[0].trim();
  const generic = !given || given === "application/octet-stream";
  if (!generic && given !== expected && !mimeCompatible(given, expected)) {
    throw new AppError(400, "The file extension doesn’t match its type.");
  }
  return {
    filename: originalName,
    mimeType: generic ? expected : given,
    sizeBytes: input.data.length,
  };
}

function mimeCompatible(given: string, expected: string) {
  if (given === expected) return true;
  if (expected === "image/vnd.adobe.photoshop" && given === "application/vnd.adobe.photoshop") return true;
  if (expected === "application/postscript" && given === "application/illustrator") return true;
  if (expected === "text/csv" && given === "application/vnd.ms-excel") return true;
  if (expected === "text/plain" && given === "text/csv") return true;
  return false;
}

export async function fileFromForm(form: FormData, field = "file") {
  const files = form
    .getAll(field)
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
  const file = files[0];
  if (!file) return null;
  const data = Buffer.from(await file.arrayBuffer());
  const checked = validateUpload({ data, filename: file.name, mimeType: file.type });
  return { data, ...checked };
}
