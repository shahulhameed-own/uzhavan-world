/**
 * AI Tamil Speech Engine for Uzhavan World farmers.
 * Uses server-side Gemini TTS (`gemini-3.8-flash-lite-tts` via POST /api/ai/tts)
 * to speak naturally in Tamil on every device, with automatic fallback to browser Web Speech API.
 */

import type { RegionalLanguage, UiLang } from '../types';

export type SpeechStatus = 'idle' | 'loading' | 'speaking';

type SpeechListener = (status: SpeechStatus, spokenText: string) => void;

const listeners = new Set<SpeechListener>();
const audioCache = new Map<string, { audioBase64: string; mimeType: string; spokenText: string }>();

let currentStatus: SpeechStatus = 'idle';
let currentSpokenText = '';
let activeAudio: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;

function notify(status: SpeechStatus, text = ''): void {
  currentStatus = status;
  currentSpokenText = text;
  for (const listener of listeners) {
    listener(currentStatus, currentSpokenText);
  }
}

export function subscribeSpeechState(listener: SpeechListener): () => void {
  listeners.add(listener);
  listener(currentStatus, currentSpokenText);
  return () => {
    listeners.delete(listener);
  };
}

export function stopSpeaking(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
  notify('idle', '');
}

function fallbackBrowserTamilSpeech(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    notify('idle', '');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ta-IN';
    utterance.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const tamilVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ta'));
    if (tamilVoice) {
      utterance.voice = tamilVoice;
    }
    utterance.onstart = () => notify('speaking', text);
    utterance.onend = () => notify('idle', '');
    utterance.onerror = () => notify('idle', '');
    window.speechSynthesis.speak(utterance);
  } catch {
    notify('idle', '');
  }
}

async function playBase64Wav(
  audioBase64: string,
  mimeType: string,
  spokenText: string
): Promise<void> {
  const audio = new Audio(`data:${mimeType || 'audio/wav'};base64,${audioBase64}`);
  activeAudio = audio;
  notify('speaking', spokenText);

  audio.onended = () => {
    if (activeAudio === audio) {
      activeAudio = null;
      notify('idle', '');
    }
  };

  audio.onerror = () => {
    if (activeAudio === audio) {
      activeAudio = null;
      fallbackBrowserTamilSpeech(spokenText);
    }
  };

  await audio.play();
}

export async function speakForFarmer(
  text: string,
  _lang: UiLang | RegionalLanguage = 'Tamil'
): Promise<void> {
  const clean = text.replace(/[*#_`~]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return;

  stopSpeaking();

  const cached = audioCache.get(clean);
  if (cached) {
    try {
      await playBase64Wav(cached.audioBase64, cached.mimeType, cached.spokenText);
      return;
    } catch {
      fallbackBrowserTamilSpeech(cached.spokenText);
      return;
    }
  }

  const controller = new AbortController();
  activeAbortController = controller;
  notify('loading', clean);

  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean, language: 'Tamil' }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error('TTS request failed');
    }

    const data = (await res.json()) as {
      audioBase64?: string;
      mimeType?: string;
      spokenText?: string;
    };

    if (controller.signal.aborted) return;

    if (!data.audioBase64) {
      throw new Error('Empty TTS audio');
    }

    const item = {
      audioBase64: data.audioBase64,
      mimeType: data.mimeType || 'audio/wav',
      spokenText: data.spokenText || clean,
    };
    audioCache.set(clean, item);

    await playBase64Wav(item.audioBase64, item.mimeType, item.spokenText);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return;
    }
    fallbackBrowserTamilSpeech(clean);
  }
}
