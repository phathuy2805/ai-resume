import { readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { AudioConversionError, AudioConverterService } from './audio-converter.service.js';

/** WAV 8kHz stereo 16-bit, 0,5 giây im lặng. */
function makeWav(sampleRate = 8000, channels = 2, seconds = 0.5): Buffer {
  const dataLength = Math.round(sampleRate * seconds) * channels * 2;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataLength, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataLength, 40);
  return Buffer.concat([header, Buffer.alloc(dataLength)]);
}

async function leftoverTempDirs(): Promise<string[]> {
  return (await readdir(tmpdir())).filter((name) => name.startsWith('hireflow-audio-'));
}

describe('AudioConverterService.toWav (ffmpeg thật)', () => {
  const converter = new AudioConverterService();

  it('đổi sang WAV 16kHz mono', async () => {
    const before = await leftoverTempDirs();
    const wav = await converter.toWav(makeWav(), 'wav');

    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(wav.readUInt16LE(22)).toBe(1); // mono
    expect(wav.readUInt32LE(24)).toBe(16000); // 16kHz
    expect(await leftoverTempDirs()).toEqual(before);
  }, 30_000);

  it('file hỏng → AudioConversionError, vẫn xóa thư mục tạm', async () => {
    const before = await leftoverTempDirs();
    await expect(converter.toWav(Buffer.from('không phải audio'), 'webm')).rejects.toBeInstanceOf(
      AudioConversionError,
    );
    expect(await leftoverTempDirs()).toEqual(before);
  }, 30_000);
});
