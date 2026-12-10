import { motion } from 'motion/react';
import type { Lang } from '../i18n/translations';

interface LanguageToggle3DProps {
  lang: Lang;
  onChange: (lang: Lang) => void;
}

export function LanguageToggle3D({ lang, onChange }: LanguageToggle3DProps) {
  return (
    <div
      className="inline-flex items-center gap-1 rounded-sm border border-stone-300 bg-[#ECE9E2] p-1 shadow-[inset_0_2px_4px_rgba(20,20,19,0.08)]"
      style={{ perspective: '600px' }}
      role="group"
      aria-label="Til / Язык"
    >
      {(
        [
          { code: 'uz', label: 'UZB' },
          { code: 'ru', label: 'RUS' },
        ] as const
      ).map((item) => {
        const active = lang === item.code;
        return (
          <motion.button
            key={item.code}
            type="button"
            onClick={() => onChange(item.code)}
            whileTap={{ y: 2, rotateX: 8 }}
            animate={{
              y: active ? -1 : 0,
              rotateX: active ? 0 : -4,
            }}
            transition={{ type: 'spring', stiffness: 450, damping: 28 }}
            style={{ transformStyle: 'preserve-3d' }}
            className={`relative flex h-8 items-center justify-center px-3 font-mono text-[11px] font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'bg-[#D9480F] text-white shadow-[0_3px_0_#9A3412,inset_0_1px_0_rgba(255,255,255,0.35)]'
                : 'bg-white text-stone-700 shadow-[0_2px_0_#D6D3D1,inset_0_1px_0_rgba(255,255,255,0.9)] hover:text-stone-950'
            }`}
          >
            {item.label}
          </motion.button>
        );
      })}
    </div>
  );
}
