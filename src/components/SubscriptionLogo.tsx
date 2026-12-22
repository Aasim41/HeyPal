'use client';

import { CategoryIcon } from '@/components/CategoryIcon';
import { cn } from '@/lib/utils';

interface SubscriptionLogoProps {
  merchant: string;
  category?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
};

export function SubscriptionLogo({
  merchant,
  category,
  size = 'sm',
  className,
}: SubscriptionLogoProps) {
  const m = (merchant || '').toLowerCase();
  const sz = cn(SIZE_MAP[size], 'shrink-0 rounded-[4px]', className);

  // Netflix
  if (/netflix/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Netflix">
        <rect width="24" height="24" rx="5" fill="#141414" />
        <path d="M6.5 4.5h3.1l4.8 11.4V4.5h3.1v15h-3.1L9.6 8.1v11.4H6.5v-15Z" fill="#E50914" />
      </svg>
    );
  }

  // Spotify
  if (/spotify/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Spotify">
        <circle cx="12" cy="12" r="11" fill="#1DB954" />
        <path
          d="M6.8 9.7c3.4-1 7.6-.8 10.6.8M7.5 12.8c2.8-.8 6.1-.6 8.6.7M8.3 15.7c2.2-.6 4.7-.4 6.7.5"
          fill="none"
          stroke="#0A0A0A"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // YouTube Music (check before generic YouTube)
  if (/youtube\s*music|yt\s*music/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="YouTube Music">
        <circle cx="12" cy="12" r="11" fill="#FF0000" />
        <circle cx="12" cy="12" r="6.4" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />
        <polygon points="10.2,9.1 15.5,12 10.2,14.9" fill="#FFFFFF" />
      </svg>
    );
  }

  // YouTube / YouTube Premium
  if (/youtube|yt\s*premium/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="YouTube">
        <rect x="1.5" y="4.5" width="21" height="15" rx="4.5" fill="#FF0000" />
        <polygon points="9.8,8.3 16.2,12 9.8,15.7" fill="#FFFFFF" />
      </svg>
    );
  }

  // Amazon Prime / Prime Video
  if (/prime|amazon/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Amazon Prime">
        <rect width="24" height="24" rx="5" fill="#00A8E1" />
        <path
          d="M5.5 13.5c3.8 2.8 8.7 2.8 12.8.1"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M16.2 12.3l2.6.8-.9 2.4"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="12" y="10.2" textAnchor="middle" fill="#FFFFFF" fontSize="6.5" fontWeight="800" fontFamily="sans-serif">
          prime
        </text>
      </svg>
    );
  }

  // Apple Music
  if (/apple\s*music/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Apple Music">
        <rect width="24" height="24" rx="5" fill="#FA243C" />
        <path
          d="M15.8 6.2l-6 1.4v7.7a2.1 2.1 0 1 1-1.4-2V7.2l7.4-1.8v8.4a2.1 2.1 0 1 1-1.4-2V6.2h1.4Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // Apple TV+ / Apple One / iCloud
  if (/icloud/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="iCloud">
        <rect width="24" height="24" rx="5" fill="#1D4ED8" />
        <path
          d="M7.5 16.8h9.2a3.3 3.3 0 0 0 .5-6.5A4.6 4.6 0 0 0 8.3 9a3.8 3.8 0 0 0-.8 7.8Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (/apple/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Apple">
        <rect width="24" height="24" rx="5" fill="#18181B" />
        <path
          d="M15.3 12.6c0-1.9 1.6-2.9 1.6-2.9-.9-1.3-2.3-1.5-2.8-1.5-1.2-.1-2.3.7-2.9.7-.6 0-1.5-.7-2.5-.7-1.3 0-2.5.8-3.1 1.9-1.3 2.3-.3 5.7 1 7.6.6.9 1.4 1.9 2.4 1.9.9 0 1.3-.6 2.5-.6s1.5.6 2.5.6c1 0 1.7-.9 2.3-1.8.7-1.1 1-2.1 1-2.2 0 0-2-.8-2-3Zm-1.9-5.8c.5-.7.9-1.6.8-2.5-.8 0-1.7.5-2.2 1.2-.5.6-.9 1.5-.8 2.4.9.1 1.7-.4 2.2-1.1Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // Disney+ Hotstar / JioHotstar
  if (/hotstar|disney/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Disney+ Hotstar">
        <rect width="24" height="24" rx="5" fill="#0F2B6B" />
        <path
          d="M12 4.8l1.6 4.4 4.7.1-3.7 2.8 1.4 4.4-4-2.7-4 2.7 1.4-4.4-3.7-2.8 4.7-.1L12 4.8Z"
          fill="#38BDF8"
        />
      </svg>
    );
  }

  // Google One
  if (/google\s*one|google/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Google One">
        <rect width="24" height="24" rx="5" fill="#18181B" />
        <path d="M13 5.5v13" stroke="#4285F4" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M9.2 8.8l3.8-3.3" stroke="#EA4335" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="13" cy="17.2" r="1.6" fill="#34A853" />
        <circle cx="9.2" cy="8.8" r="1.6" fill="#FBBC05" />
      </svg>
    );
  }

  // ChatGPT / OpenAI
  if (/chatgpt|openai/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="ChatGPT">
        <rect width="24" height="24" rx="5" fill="#10A37F" />
        <circle cx="12" cy="12" r="5.5" fill="none" stroke="#FFFFFF" strokeWidth="1.7" />
        <path d="M12 6.5v11M7.2 9.2l9.6 5.6M16.8 9.2l-9.6 5.6" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  // Claude / Anthropic
  if (/claude|anthropic/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Claude">
        <rect width="24" height="24" rx="5" fill="#D97757" />
        <path
          d="M12 5.2v13.6M6.8 8.2l10.4 7.6M17.2 8.2L6.8 15.8M5.4 12h13.2"
          stroke="#FFF7ED"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // SonyLIV
  if (/sonyliv|sony/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="SonyLIV">
        <rect width="24" height="24" rx="5" fill="#1E1B4B" />
        <polygon points="8.5,6.5 17.8,12 8.5,17.5" fill="#FACC15" />
        <polygon points="10.2,9 15.2,12 10.2,15" fill="#EC4899" />
      </svg>
    );
  }

  // ZEE5
  if (/zee5/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="ZEE5">
        <rect width="24" height="24" rx="5" fill="#7E22CE" />
        <text x="12" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="900" fontFamily="sans-serif">
          Z5
        </text>
      </svg>
    );
  }

  // Jio / JioCinema / JioFiber
  if (/jio/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Jio">
        <circle cx="12" cy="12" r="11" fill="#0F3CC9" />
        <text x="12" y="15" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="900" fontFamily="sans-serif">
          Jio
        </text>
      </svg>
    );
  }

  // Airtel / Airtel Xstream
  if (/airtel/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Airtel">
        <rect width="24" height="24" rx="5" fill="#E40000" />
        <path
          d="M15.8 7.5c-2.5-.6-6.2 1.2-7.1 4.2-.8 2.6.8 4.9 3.3 4.9 2.2 0 4.4-1.8 4.4-4 0-1.6-1.2-2.6-2.7-2.3-1.2.2-2.1 1.2-2.1 2.4"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Notion
  if (/notion/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Notion">
        <rect x="2" y="2" width="20" height="20" rx="4" fill="#FFFFFF" />
        <path d="M7.5 6.8h2.6l4.8 7.2V6.8h2.1v10.4h-2.5l-4.9-7.4v7.4H7.5V6.8Z" fill="#111111" />
      </svg>
    );
  }

  // Adobe
  if (/adobe/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Adobe">
        <rect width="24" height="24" rx="5" fill="#EB1000" />
        <path d="M13.9 5.5H19v13L13.9 5.5ZM10.1 5.5H5v13l5.1-13ZM12 10.3l3.1 8.2h-2l-.9-2.5h-2.2L12 10.3Z" fill="#FFFFFF" />
      </svg>
    );
  }

  // Dropbox
  if (/dropbox/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Dropbox">
        <rect width="24" height="24" rx="5" fill="#0061FF" />
        <path
          d="M12 6.5l-4.8 3 4.8 3 4.8-3-4.8-3ZM7.2 12.5l4.8 3 4.8-3-4.8-3-4.8 3ZM7.2 16.5l4.8 2.8 4.8-2.8-4.8-2.5-4.8 2.5Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // GitHub
  if (/github/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="GitHub">
        <circle cx="12" cy="12" r="11" fill="#181717" />
        <path
          d="M12 5.2a6.8 6.8 0 0 0-2.1 13.3c.3.1.5-.1.5-.3v-1.2c-1.9.4-2.3-.9-2.3-.9-.3-.8-.8-1-.8-1-.6-.4 0-.4 0-.4.7.1 1.1.7 1.1.7.6 1.1 1.6.8 2 .6.1-.5.3-.8.5-1-1.5-.2-3.1-.8-3.1-3.4 0-.7.3-1.4.7-1.9-.1-.2-.3-.9.1-1.8 0 0 .6-.2 1.9.7a6.6 6.6 0 0 1 3.4 0c1.3-.9 1.9-.7 1.9-.7.4.9.1 1.6.1 1.8.4.5.7 1.1.7 1.9 0 2.6-1.6 3.2-3.1 3.4.3.2.5.7.5 1.3v2c0 .2.1.4.5.3A6.8 6.8 0 0 0 12 5.2Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // Cult.fit / Gym / Fitness
  if (/cult\.?fit|cure\.?fit/.test(m)) {
    return (
      <svg viewBox="0 0 24 24" className={sz} aria-label="Cult.fit">
        <rect width="24" height="24" rx="5" fill="#FF3278" />
        <text x="12" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="900" fontFamily="sans-serif">
          fit
        </text>
      </svg>
    );
  }

  return <CategoryIcon category={category || 'Miscellaneous'} className={cn(SIZE_MAP[size], className)} />;
}
