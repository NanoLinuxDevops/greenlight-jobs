import mammoth from 'mammoth';
import { extractText } from 'unpdf';

export const RESUME_TYPES = {
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    '.docx',
} as const;

export type ResumeContentType = keyof typeof RESUME_TYPES;

export async function extractResumeText(
  data: Buffer,
  contentType: string,
): Promise<string> {
  if (contentType === 'application/pdf') {
    const { text } = await extractText(new Uint8Array(data), {
      mergePages: true,
    });
    return text;
  }
  const { value } = await mammoth.extractRawText({ buffer: data });
  return value;
}
