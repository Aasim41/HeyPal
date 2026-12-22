'use client';

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { KoraMoodState } from '@/lib/db';
import { getPaletteById } from '@/lib/koraStore';

interface KoraAvatarProps {
  mood?: KoraMoodState;
  paletteId?: string;
  auraId?: string; // frame style: square | double | dashed | minimal
  accessoryId?: string;
  size?: number;
  interactive?: boolean;
  onTap?: () => void;
  className?: string;
}

/**
 * Clean flat geometric companion mark.
 * Solid White & Coffee colors only — NO gradients, NO orbs, NO blur glows.
 * Subtle GSAP breathing & tap response.
 */
export function KoraAvatar({
  mood = 'idle',
  paletteId = 'espresso',
  auraId = 'square',
  accessoryId = 'none',
  size = 88,
  interactive = true,
  onTap,
  className = '',
}: KoraAvatarProps) {
  const palette = getPaletteById(paletteId);
  const [blinking, setBlinking] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const schedule = () =>
      window.setTimeout(() => {
        if (!alive) return;
        setBlinking(true);
        window.setTimeout(() => {
          if (alive) setBlinking(false);
        }, 140);
        timer = schedule();
      }, 3200 + Math.random() * 2600);
    let timer = schedule();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!boxRef.current) return;
    const ctx = gsap.context(() => {
      gsap.to(boxRef.current, {
        y: -3,
        duration: 2.2,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, boxRef);
    return () => ctx.revert();
  }, []);

  const handlePress = () => {
    if (!interactive) return;
    if (boxRef.current) {
      gsap.fromTo(
        boxRef.current,
        { scale: 1 },
        { scale: 0.92, duration: 0.1, yoyo: true, repeat: 1, ease: 'power2.inOut' }
      );
    }
    onTap?.();
  };

  const renderMouth = () => {
    const stroke = palette.feature;
    switch (mood) {
      case 'excited':
      case 'proud':
        return <path d="M36 58 Q48 69 60 58" stroke={stroke} strokeWidth="4" strokeLinecap="round" fill="none" />;
      case 'focused':
        return <line x1="38" y1="60" x2="58" y2="60" stroke={stroke} strokeWidth="4" strokeLinecap="round" />;
      case 'judging':
        return <path d="M38 61 L58 58" stroke={stroke} strokeWidth="4" strokeLinecap="round" />;
      case 'calm':
        return <path d="M39 59 Q48 64 57 59" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" fill="none" />;
      case 'sleepy':
        return <line x1="42" y1="61" x2="54" y2="61" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />;
      default:
        return <path d="M38 58 Q48 66 58 58" stroke={stroke} strokeWidth="3.8" strokeLinecap="round" fill="none" />;
    }
  };

  const renderAccessory = () => {
    switch (accessoryId) {
      case 'glasses':
        return (
          <g stroke={palette.feature} strokeWidth="2.8" fill="none">
            <rect x="25" y="34" width="18" height="14" rx="4" />
            <rect x="53" y="34" width="18" height="14" rx="4" />
            <line x1="43" y1="41" x2="53" y2="41" />
          </g>
        );
      case 'leaf':
        return (
          <g transform="translate(48, 12)">
            <path d="M0 10 L0 1" stroke="#4F6F58" strokeWidth="3" strokeLinecap="round" />
            <path d="M1 3 C9 -4, 15 0, 10 6 C6 9, 1 6, 1 3 Z" fill="#5F7F66" />
          </g>
        );
      case 'headphones':
        return (
          <g>
            <path d="M16 42 C16 14, 80 14, 80 42" stroke={palette.accent} strokeWidth="5" fill="none" strokeLinecap="round" />
            <rect x="10" y="38" width="9" height="18" rx="4" fill={palette.accent} />
            <rect x="77" y="38" width="9" height="18" rx="4" fill={palette.accent} />
          </g>
        );
      case 'crown':
        return (
          <path
            d="M32 22 L35 10 L44 17 L48 8 L52 17 L61 10 L64 22 Z"
            fill="#C08B5C"
            stroke="#8D5B3E"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        );
      case 'cap':
        return (
          <g>
            <path d="M26 24 C26 12, 70 12, 70 24 Z" fill={palette.accent} />
            <rect x="26" y="21" width="52" height="5" rx="2.5" fill={palette.accent} />
          </g>
        );
      default:
        return null;
    }
  };

  const eyesClosed = blinking || mood === 'sleepy';
  const strokeDash = auraId === 'dashed' ? '6 5' : undefined;

  return (
    <div
      ref={boxRef}
      onClick={handlePress}
      role={interactive ? 'button' : undefined}
      aria-label="HeyPal companion mark"
      className={`inline-flex items-center justify-center select-none ${interactive ? 'cursor-pointer touch-manipulation' : ''} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 96 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {auraId === 'double' && (
          <rect
            x="4"
            y="4"
            width="88"
            height="88"
            rx="24"
            stroke={palette.border}
            strokeWidth="2"
            fill="none"
          />
        )}
        <rect
          x={auraId === 'double' ? '11' : '8'}
          y={auraId === 'double' ? '11' : '8'}
          width={auraId === 'double' ? '74' : '80'}
          height={auraId === 'double' ? '74' : '80'}
          rx={auraId === 'minimal' ? '26' : '22'}
          fill={palette.fill}
          stroke={auraId === 'minimal' ? 'none' : palette.border}
          strokeWidth="2.5"
          strokeDasharray={strokeDash}
        />

        {/* Eyes */}
        {eyesClosed ? (
          <g stroke={palette.feature} strokeWidth="3.8" strokeLinecap="round">
            <line x1="30" y1="42" x2="40" y2="42" />
            <line x1="56" y1="42" x2="66" y2="42" />
          </g>
        ) : (
          <g fill={palette.feature}>
            <rect x="31" y="37" width="7" height="10" rx="3.5" />
            <rect x="58" y="37" width="7" height="10" rx="3.5" />
          </g>
        )}

        {/* Mouth */}
        {renderMouth()}

        {/* Accessory */}
        {renderAccessory()}
      </svg>
    </div>
  );
}
