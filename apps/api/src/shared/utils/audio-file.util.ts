export type AudioMimeType = 'audio/webm' | 'audio/mp4' | 'audio/ogg' | 'audio/wav';
export type AudioExtension = 'webm' | 'mp4' | 'ogg' | 'wav';

export interface DetectedAudioFormat {
  mimeType: AudioMimeType;
  extension: AudioExtension;
}

/** MIME trình duyệt hay gửi cho các định dạng ghi âm được nhận (đã bỏ phần "; codecs=..."). */
const ACCEPTED_DECLARED_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/vnd.wave',
]);

/**
 * MIME client khai báo có thuộc nhóm audio được nhận không.
 * Bỏ tham số phía sau và không phân biệt hoa thường: "audio/webm;codecs=opus" → hợp lệ.
 */
export function isAcceptedAudioMimeType(mimeType: string | undefined): boolean {
  if (!mimeType) return false;
  return ACCEPTED_DECLARED_MIME_TYPES.has(mimeType.split(';')[0]!.trim().toLowerCase());
}

/**
 * Nhận diện file ghi âm theo magic bytes (không tin MIME client gửi):
 * - WebM (Chrome, Edge, Firefox): EBML header 1A 45 DF A3.
 * - MP4 (Safari): "ftyp" ở byte 4.
 * - OGG: "OggS".
 * - WAV: "RIFF" .... "WAVE".
 */
export function detectAudioFormat(buffer: Buffer): DetectedAudioFormat | null {
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { mimeType: 'audio/webm', extension: 'webm' };
  }

  if (buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { mimeType: 'audio/mp4', extension: 'mp4' };
  }

  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'OggS') {
    return { mimeType: 'audio/ogg', extension: 'ogg' };
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return { mimeType: 'audio/wav', extension: 'wav' };
  }

  return null;
}
