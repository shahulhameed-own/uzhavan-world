import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Check,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FusedDisasterPrediction, UiLang } from '../types';
import { speakForFarmer } from '../utils/speech';

interface DisasterAlertBannerProps {
  uiLang: UiLang;
  prediction: FusedDisasterPrediction | null;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onAcknowledge: () => void;
  onTriggerEmergencyAi: () => void;
}

function playAlarmChime(isEmergency: boolean): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = isEmergency ? [880, 660, 880] : [660, 523.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.21);
    });
  } catch {
    // Browser autoplay policy may block audio until user interaction
  }
}

export const DisasterAlertBanner: React.FC<DisasterAlertBannerProps> = ({
  uiLang,
  prediction,
  audioEnabled,
  onToggleAudio,
  onAcknowledge,
  onTriggerEmergencyAi,
}) => {
  const lastSoundedTimestampRef = useRef<string | null>(null);

  const isAlertActive =
    prediction &&
    (prediction.overallLevel === 'Emergency' || prediction.overallLevel === 'Warning') &&
    !prediction.acknowledged;

  useEffect(() => {
    if (!isAlertActive || !prediction || !audioEnabled) return;
    if (lastSoundedTimestampRef.current !== prediction.computedAt) {
      lastSoundedTimestampRef.current = prediction.computedAt;
      playAlarmChime(prediction.overallLevel === 'Emergency');
    }
  }, [isAlertActive, prediction, audioEnabled]);

  if (!isAlertActive || !prediction) return null;

  const isEmergency = prediction.overallLevel === 'Emergency';
  const spokenText =
    uiLang === 'ta'
      ? `${prediction.tamilHeadline}. அடுத்த 3 மணி நேரத்தில் மழை வாய்ப்பு ${prediction.rainProbabilityNext3Hours} சதவீதம்.`
      : `${prediction.headline}. Rain probability in next 3 hours is ${prediction.rainProbabilityNext3Hours} percent.`;

  return (
    <div
      role="alert"
      className={`border-b px-4 sm:px-8 py-4 ${
        isEmergency
          ? 'bg-red-700 text-white border-red-800'
          : 'bg-amber-50 text-stone-900 border-amber-300'
      }`}
    >
      <div className="max-w-[1220px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {isEmergency ? (
            <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5 text-white" />
          ) : (
            <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5 text-amber-700" />
          )}
          <div className="min-w-0">
            <p className="text-base font-bold leading-snug">
              {uiLang === 'ta' ? prediction.tamilHeadline : prediction.headline}
            </p>
            <p
              className={`text-xs mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                isEmergency ? 'text-red-100' : 'text-stone-700'
              }`}
            >
              <span>
                {uiLang === 'ta' ? 'அடுத்த 3 மணி நேர மழை வாய்ப்பு:' : 'Next-3h Rain Chance:'}{' '}
                <span className="font-mono tabular-nums font-bold">
                  {prediction.rainProbabilityNext3Hours}%
                </span>
              </span>
              {prediction.autoValveProtectionEngaged && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold">
                    {uiLang === 'ta'
                      ? 'பாசன வால்வு தானாக நிறுத்தப்பட்டது'
                      : 'Water Valve Auto-Stopped for Safety'}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => speakForFarmer(spokenText, uiLang === 'ta' ? 'Tamil' : 'English')}
            className={`min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              isEmergency
                ? 'bg-white text-red-900 hover:bg-red-50'
                : 'bg-stone-900 text-white hover:bg-stone-800'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            {uiLang === 'ta' ? 'குரலில் கேள் (Listen)' : 'Listen in Voice'}
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioEnabled ? 'Mute disaster chime' : 'Enable disaster chime'}
            className={`min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              isEmergency
                ? 'bg-red-800/80 hover:bg-red-900 text-white'
                : 'bg-white border border-amber-300 hover:bg-amber-100 text-stone-800'
            }`}
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {audioEnabled
              ? uiLang === 'ta'
                ? 'மணி ஒலி: ஆன்'
                : 'Alarm: ON'
              : uiLang === 'ta'
                ? 'மணி ஒலி: ஆஃப்'
                : 'Alarm: OFF'}
          </button>

          <button
            type="button"
            onClick={onTriggerEmergencyAi}
            className={`min-h-[42px] px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              isEmergency
                ? 'bg-red-950 text-white hover:bg-stone-900'
                : 'bg-emerald-900 text-white hover:bg-emerald-800'
            }`}
          >
            {uiLang === 'ta' ? 'பாதுகாப்பு வழிமுறை' : 'Safety Steps'}
          </button>

          <button
            type="button"
            onClick={onAcknowledge}
            className={`min-h-[42px] inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              isEmergency
                ? 'bg-red-800/60 hover:bg-red-900 text-red-100'
                : 'text-stone-700 hover:bg-amber-200/70'
            }`}
          >
            <Check className="w-4 h-4" />
            {uiLang === 'ta' ? 'சரி (OK)' : 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
};
