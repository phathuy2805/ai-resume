import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { Injectable } from '@nestjs/common';
import ffmpegStatic from 'ffmpeg-static';

const execFileAsync = promisify(execFile);

/**
 * Đường dẫn file chạy ffmpeg. Gói dùng `module.exports = path` (CommonJS) nên kiểu khai báo
 * không khớp với default import của ESM; giá trị thật là string, hoặc null nếu không có bản cho hệ điều hành này.
 */
const ffmpegPath = ffmpegStatic as unknown as string | null;

/** Đổi 1 file tối đa vài phút: quá thời gian này coi như ffmpeg treo. */
export const AUDIO_CONVERT_TIMEOUT_MS = 60_000;

/** Lỗi khi ffmpeg không đổi được file (file hỏng, sai định dạng, thiếu ffmpeg...). */
export class AudioConversionError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AudioConversionError';
  }
}

/**
 * Đổi file ghi âm của trình duyệt (webm / mp4 / ogg / wav) sang WAV 16kHz mono,
 * định dạng Gemini nhận được (W3-BE-02 Phần 3). Dùng ffmpeg của gói ffmpeg-static,
 * không cần cài ffmpeg trên máy chủ.
 *
 * File tạm nằm trong thư mục tạm riêng của hệ điều hành và luôn bị xóa, kể cả khi lỗi.
 */
@Injectable()
export class AudioConverterService {
  async toWav(input: Buffer, extension: string): Promise<Buffer> {
    if (!ffmpegPath) {
      throw new AudioConversionError('ffmpeg-static không có bản ffmpeg cho hệ điều hành này');
    }

    const dir = await mkdtemp(path.join(tmpdir(), 'hireflow-audio-'));
    const inputFile = path.join(dir, `input.${extension.replace(/[^a-z0-9]/gi, '') || 'bin'}`);
    const outputFile = path.join(dir, 'output.wav');
    try {
      await writeFile(inputFile, input);
      await execFileAsync(
        ffmpegPath,
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          inputFile,
          '-ac',
          '1',
          '-ar',
          '16000',
          '-f',
          'wav',
          outputFile,
        ],
        { timeout: AUDIO_CONVERT_TIMEOUT_MS, windowsHide: true },
      );
      return await readFile(outputFile);
    } catch (error) {
      throw new AudioConversionError('ffmpeg không đổi được file ghi âm sang WAV', {
        cause: error,
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
