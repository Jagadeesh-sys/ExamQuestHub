import React, { useEffect, useState } from 'react';
import { Cpu } from 'lucide-react';
import {
  DEFAULT_AI_MODELS,
  fetchAvailableAIModels,
  savePreferredModel,
} from '../services/aiEducationService.js';

export function useAIModelCatalog() {
  const [catalog, setCatalog] = useState({
    models: DEFAULT_AI_MODELS,
    activeCount: 3,
    ttsAvailable: true,
    ttsModel: 'gemini-3.8-flash-lite-tts',
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchAvailableAIModels(controller.signal).then((data) => {
      if (data && Array.isArray(data.models)) {
        setCatalog(data);
      }
    });
    return () => controller.abort();
  }, []);

  return catalog;
}

export default function AIModelSelector({
  value = 'auto',
  onChange,
  models: externalModels,
  compact = false,
  className = '',
  label = 'AI Model',
}) {
  const loadedCatalog = useAIModelCatalog();
  const models = externalModels || loadedCatalog.models;

  const handleSelect = (nextId) => {
    savePreferredModel(nextId);
    onChange?.(nextId);
  };

  if (compact) {
    return (
      <label className={`inline-flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-[#12345A] ${className}`}>
        <Cpu className="w-3 h-3 text-[#2468B4] shrink-0" />
        <span className="sr-only">{label}</span>
        <select
          value={value}
          onChange={(e) => handleSelect(e.target.value)}
          aria-label={label}
          className="bg-transparent text-[11px] font-semibold text-[#12345A] focus:outline-hidden cursor-pointer max-w-[165px] truncate"
        >
          {models.map((m) => (
            <option key={m.id} value={m.id} disabled={!m.available}>
              {m.shortLabel}
              {!m.available && m.requiredSecret ? ` (Add ${m.requiredSecret})` : ''}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#12345A]">
          <Cpu className="w-3.5 h-3.5 text-[#2468B4]" />
          <span>{label}</span>
        </div>
        <span className="text-[11px] text-slate-500">
          {models.filter((m) => m.available && m.id !== 'auto').length} active free models
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
        {models.map((m) => {
          const isSelected = value === m.id;
          return (
            <button
              key={m.id}
              type="button"
              disabled={!m.available}
              onClick={() => handleSelect(m.id)}
              title={
                m.available
                  ? m.specialty
                  : `${m.label} becomes active when ${m.requiredSecret} is added in Settings > Secrets`
              }
              className={`text-left p-2.5 rounded-xl border transition-all flex flex-col justify-between gap-1 ${
                !m.available
                  ? 'bg-slate-50 border-slate-200/80 text-slate-400 cursor-not-allowed opacity-70'
                  : isSelected
                  ? 'bg-[#EAF3FF] border-[#2468B4] text-[#12345A] ring-1 ring-[#2468B4]/30 cursor-pointer'
                  : 'bg-white border-[#E3EAF2] hover:border-[#2468B4]/50 text-slate-700 cursor-pointer'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span className="text-xs font-bold truncate">{m.shortLabel}</span>
                <span
                  className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                    !m.available
                      ? 'bg-slate-200/80 text-slate-500'
                      : isSelected
                      ? 'bg-[#12345A] text-white'
                      : 'bg-[#F6F8FC] text-[#2468B4]'
                  }`}
                >
                  {m.available ? m.speedBadge : m.providerLabel}
                </span>
              </div>
              <p className="text-[10.5px] leading-snug line-clamp-2 opacity-85">
                {m.available ? m.specialty : `Add ${m.requiredSecret} in Secrets to activate`}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
