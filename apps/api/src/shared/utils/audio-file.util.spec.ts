import { describe, expect, it } from 'vitest';
import { detectAudioFormat, isAcceptedAudioMimeType } from './audio-file.util.js';

const WEBM = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x1c]), Buffer.from('ftypM4A isom', 'ascii')]);
const OGG = Buffer.from('OggS\x00\x02\x00\x00', 'latin1');
const WAV = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0, 0, 0]),
  Buffer.from('WAVEfmt ', 'ascii'),
]);

describe('detectAudioFormat', () => {
  it.each([
    ['webm', WEBM, { mimeType: 'audio/webm', extension: 'webm' }],
    ['mp4', MP4, { mimeType: 'audio/mp4', extension: 'mp4' }],
    ['ogg', OGG, { mimeType: 'audio/ogg', extension: 'ogg' }],
    ['wav', WAV, { mimeType: 'audio/wav', extension: 'wav' }],
  ])('nhận diện %s theo magic bytes', (_name, buffer, expected) => {
    expect(detectAudioFormat(buffer)).toEqual(expected);
  });

  it('PDF, ảnh WebP (cũng là RIFF), file quá ngắn → null', () => {
    expect(detectAudioFormat(Buffer.from('%PDF-1.7 ...', 'ascii'))).toBeNull();
    expect(detectAudioFormat(Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1'))).toBeNull();
    expect(detectAudioFormat(Buffer.from([0x1a, 0x45]))).toBeNull();
  });
});

describe('isAcceptedAudioMimeType', () => {
  it.each([
    'audio/webm',
    'audio/webm;codecs=opus',
    'AUDIO/MP4',
    'audio/ogg; codecs=opus',
    'audio/wav',
    'audio/x-wav',
  ])('%s → nhận', (mime) => {
    expect(isAcceptedAudioMimeType(mime)).toBe(true);
  });

  it.each(['audio/mpeg', 'video/webm', 'application/pdf', '', undefined])(
    '%s → từ chối',
    (mime) => {
      expect(isAcceptedAudioMimeType(mime)).toBe(false);
    },
  );
});
