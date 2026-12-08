/** Shared upload limit. This file has no server imports so client forms can use it. */

export const MAX_FILE_BYTES = 100 * 1024 * 1024;

export const MAX_FILE_LABEL = `${MAX_FILE_BYTES / (1024 * 1024)} MB`;

export const FILE_TOO_LARGE_MESSAGE = `This file is too large. The maximum size is ${MAX_FILE_LABEL}.`;

/** Framework body cap: the file limit plus room for multipart fields. */
export const UPLOAD_BODY_LIMIT = `${MAX_FILE_BYTES / (1024 * 1024) + 1}mb`;

export function fileTooLarge(sizeBytes: number) {
  return sizeBytes > MAX_FILE_BYTES;
}
