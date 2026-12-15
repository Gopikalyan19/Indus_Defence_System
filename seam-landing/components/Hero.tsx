"use client";

import { BrandLogo } from "./BrandLogo";
import { useT } from "./I18n";

export function Hero() {
  const t = useT();
  return (
    <div className="flex animate-fade-up flex-col items-center text-center">
      <BrandLogo className="h-10 w-10 sm:h-12 sm:w-12 min-[1920px]:h-14 min-[1920px]:w-14" />
      <p className="mt-5 eyebrow sm:mt-6">{t.hero.eyebrow}</p>
      <h1 className="mt-2 text-balance text-title-sm font-semibold text-ink-strong sm:text-title min-[1920px]:text-[38px] min-[1920px]:leading-[44px]">
        {t.hero.title}
      </h1>
      <p className="mt-2.5 max-w-[440px] text-balance text-body text-ink-muted">{t.hero.subtitle}</p>
    </div>
  );
}
