import { useCallback, useEffect, useRef, useState } from 'react';
import { pickVietnameseVoice } from '@/lib/interviewAudio';

function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function getVoicesSafe(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

export interface SpeakOptions {
  /** Vẫn phát qua `lang = 'vi-VN'` bằng giọng mặc định của trình duyệt khi chưa có giọng `vi-VN`. */
  allowFallback?: boolean;
}

export interface UseSpeakResult {
  isSupported: boolean;
  hasVietnameseVoice: boolean;
  voice: SpeechSynthesisVoice | null;
  isSpeaking: boolean;
  speak: (text: string, options?: SpeakOptions) => boolean;
  stop: () => void;
}

/**
 * Hook đọc câu hỏi phỏng vấn bằng Web Speech API (`speechSynthesis`).
 * Tự động chọn giọng `vi-VN` (lắng nghe `voiceschanged` cho Chrome/Edge).
 * Nếu trình duyệt không có giọng tiếng Việt thì không đọc (chỉ hiển thị chữ).
 */
export function useSpeak(): UseSpeakResult {
  const isSupported = isSpeechSynthesisSupported();
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(() =>
    pickVietnameseVoice(getVoicesSafe()),
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const utteranceTokenRef = useRef(0);

  useEffect(() => {
    if (!isSupported) return;
    const synth = window.speechSynthesis;

    const handleVoicesChanged = () => {
      setVoice(pickVietnameseVoice(getVoicesSafe()));
    };

    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', handleVoicesChanged);
    }
    const timer = window.setTimeout(handleVoicesChanged, 0);

    return () => {
      window.clearTimeout(timer);
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', handleVoicesChanged);
      }
      utteranceTokenRef.current += 1;
      try {
        synth.cancel();
      } catch {
        // Bỏ qua lỗi trình duyệt khi hủy đọc lúc unmount
      }
    };
  }, [isSupported]);

  const stop = useCallback(() => {
    utteranceTokenRef.current += 1;
    setIsSpeaking(false);
    if (!isSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Bỏ qua lỗi khi hủy speechSynthesis
    }
  }, [isSupported]);

  const speak = useCallback(
    (text: string, options?: SpeakOptions): boolean => {
      const normalized = text.trim();
      if (!isSupported || !normalized) return false;

      const selectedVoice = voice ?? pickVietnameseVoice(getVoicesSafe());
      if (!selectedVoice && !options?.allowFallback) return false;

      const synth = window.speechSynthesis;
      const token = utteranceTokenRef.current + 1;
      utteranceTokenRef.current = token;

      try {
        synth.cancel();
        const utterance = new SpeechSynthesisUtterance(normalized);
        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }
        utterance.lang = selectedVoice?.lang || 'vi-VN';

        utterance.onstart = () => {
          if (utteranceTokenRef.current === token) setIsSpeaking(true);
        };
        utterance.onend = () => {
          if (utteranceTokenRef.current === token) setIsSpeaking(false);
        };
        utterance.onerror = () => {
          if (utteranceTokenRef.current === token) setIsSpeaking(false);
        };

        synth.speak(utterance);
        return true;
      } catch {
        if (utteranceTokenRef.current === token) setIsSpeaking(false);
        return false;
      }
    },
    [isSupported, voice],
  );

  return {
    isSupported,
    hasVietnameseVoice: voice !== null,
    voice,
    isSpeaking,
    speak,
    stop,
  };
}
