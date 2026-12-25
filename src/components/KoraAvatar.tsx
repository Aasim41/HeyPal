'use client';

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { KoraMoodState } from '@/lib/db';
import { getPaletteById } from '@/lib/koraStore';

interface KoraAvatarProps {
  mood?: KoraMoodState;
  paletteId?: string;
  auraId?: string;
  accessoryId?: string;
  eyeStyle?: string;
  cheekStyle?: string;
  size?: number;
  interactive?: boolean;
  onTap?: () => void;
  burstTrigger?: number;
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
  eyeStyle = 'pill',
  cheekStyle = 'none',
  size = 88,
  interactive = true,
  onTap,
  burstTrigger = 0,
  className = '',
}: KoraAvatarProps) {
  const palette = getPaletteById(paletteId);
  const [blinking, setBlinking] = useState(false);
  const [burstTick, setBurstTick] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const burstRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (burstTrigger > 0) {
      setBurstTick((t) => t + 1);
      if (boxRef.current) {
        gsap.fromTo(
          boxRef.current,
          { scale: 1, rotation: 0 },
          {
            keyframes: [
              { scaleX: 1.12, scaleY: 0.88, rotation: -6, duration: 0.09 },
              { scaleX: 0.94, scaleY: 1.1, rotation: 7, duration: 0.13 },
              { scaleX: 1.04, scaleY: 0.96, rotation: -3, duration: 0.1 },
              { scaleX: 1, scaleY: 1, rotation: 0, duration: 0.14 },
            ],
            ease: 'power2.out',
          }
        );
      }
    }
  }, [burstTrigger]);

  useEffect(() => {
    if (burstTick === 0 || !burstRef.current) return;
    const sparks = burstRef.current.querySelectorAll('[data-burst]');
    gsap.fromTo(
      sparks,
      { opacity: 1, scale: 0.4, x: 0, y: 0 },
      {
        opacity: 0,
        scale: 1.1,
        x: (i) => [-26, 26, -18, 22, 0][i % 5],
        y: (i) => [-28, -24, -40, -38, -46][i % 5],
        duration: 0.72,
        ease: 'power2.out',
      }
    );
  }, [burstTick]);

  const handlePress = () => {
    if (!interactive) return;
    setBurstTick((t) => t + 1);
    if (boxRef.current) {
      gsap.fromTo(
        boxRef.current,
        { scale: 1, rotation: 0 },
        {
          keyframes: [
            { scaleX: 1.12, scaleY: 0.88, rotation: -6, duration: 0.09 },
            { scaleX: 0.94, scaleY: 1.1, rotation: 7, duration: 0.13 },
            { scaleX: 1.04, scaleY: 0.96, rotation: -3, duration: 0.1 },
            { scaleX: 1, scaleY: 1, rotation: 0, duration: 0.14 },
          ],
          ease: 'power2.out',
        }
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
      case 'beanie':
        return (
          <g>
            <path d="M22 28 C22 10, 74 10, 74 28 Z" fill={palette.border} />
            <rect x="20" y="24" width="56" height="8" rx="4" fill={palette.feature} opacity="0.92" />
            <circle cx="48" cy="10" r="5" fill={palette.feature} />
          </g>
        );
      case 'shades':
        return (
          <g>
            <rect x="23" y="34" width="21" height="13" rx="4" fill="#1F2429" />
            <rect x="52" y="34" width="21" height="13" rx="4" fill="#1F2429" />
            <rect x="44" y="38" width="8" height="3" fill="#1F2429" />
            <line x1="27" y1="38" x2="32" y2="38" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
            <line x1="56" y1="38" x2="61" y2="38" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
          </g>
        );
      case 'bow':
        return (
          <g transform="translate(64, 18)">
            <path d="M0 0 L-10 -6 L-10 6 Z" fill="#C95E73" />
            <path d="M0 0 L10 -6 L10 6 Z" fill="#C95E73" />
            <circle cx="0" cy="0" r="3.2" fill="#F2D1D8" />
          </g>
        );
      case 'scarf':
        return (
          <g>
            <rect x="14" y="68" width="68" height="11" rx="5.5" fill="#C95E73" />
            <rect x="56" y="75" width="12" height="16" rx="4" fill="#A84D64" />
            <line x1="22" y1="73.5" x2="74" y2="73.5" stroke="#F6E0E5" strokeWidth="1.8" strokeDasharray="5 5" />
          </g>
        );
      case 'bandana':
        return (
          <g>
            <rect x="12" y="23" width="72" height="8" rx="4" fill="#E89B4C" />
            <path d="M78 26 L90 21 L86 30 Z" fill="#C87E32" />
            <circle cx="48" cy="27" r="3" fill="#FAF6F1" />
          </g>
        );
      case 'star_pin':
        return (
          <g transform="translate(72, 24)">
            <path d="M0 -9 L2.6 -2.6 L9 0 L2.6 2.6 L0 9 L-2.6 2.6 L-9 0 L-2.6 -2.6 Z" fill="#E89B4C" stroke="#FAF6F1" strokeWidth="1.5" />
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
      className={`relative inline-flex items-center justify-center select-none ${interactive ? 'cursor-pointer touch-manipulation' : ''} ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Flat geometric heart & spark burst on Pet/Tap (zero emojis, zero gradients) */}
      <div ref={burstRef} className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
        <svg data-burst width="12" height="12" viewBox="0 0 16 16" className="opacity-0 absolute">
          <path d="M8 14s-5.5-3.4-5.5-7.4A3.1 3.1 0 0 1 8 4.4a3.1 3.1 0 0 1 5.5 2.2C13.5 10.6 8 14 8 14Z" fill="#C95E73" />
        </svg>
        <svg data-burst width="10" height="10" viewBox="0 0 16 16" className="opacity-0 absolute">
          <path d="M8 1l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z" fill="#E89B4C" />
        </svg>
        <svg data-burst width="9" height="9" viewBox="0 0 16 16" className="opacity-0 absolute">
          <circle cx="8" cy="8" r="5" fill="#2A6B4F" />
        </svg>
        <svg data-burst width="11" height="11" viewBox="0 0 16 16" className="opacity-0 absolute">
          <path d="M8 14s-5.5-3.4-5.5-7.4A3.1 3.1 0 0 1 8 4.4a3.1 3.1 0 0 1 5.5 2.2C13.5 10.6 8 14 8 14Z" fill="#E89B4C" />
        </svg>
        <svg data-burst width="10" height="10" viewBox="0 0 16 16" className="opacity-0 absolute">
          <path d="M8 1l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z" fill="#2A6B4F" />
        </svg>
      </div>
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
        {auraId === 'offset' && (
          <rect
            x="13"
            y="13"
            width="78"
            height="78"
            rx="22"
            fill={palette.border}
            opacity="0.28"
          />
        )}
        {auraId === 'circle' ? (
          <circle
            cx="48"
            cy="48"
            r="40"
            fill={palette.fill}
            stroke={palette.border}
            strokeWidth="2.5"
          />
        ) : auraId === 'hex' ? (
          <polygon
            points="48,6 84,26 84,70 48,90 12,70 12,26"
            fill={palette.fill}
            stroke={palette.border}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        ) : (
          <rect
            x={auraId === 'double' ? '11' : auraId === 'offset' ? '6' : '8'}
            y={auraId === 'double' ? '11' : auraId === 'offset' ? '6' : '8'}
            width={auraId === 'double' ? '74' : '80'}
            height={auraId === 'double' ? '74' : '80'}
            rx={auraId === 'pebble' ? '34' : auraId === 'minimal' ? '26' : '22'}
            fill={palette.fill}
            stroke={auraId === 'minimal' ? 'none' : palette.border}
            strokeWidth="2.5"
            strokeDasharray={strokeDash}
          />
        )}

        {/* Eyes */}
        {eyesClosed || eyeStyle === 'calm' ? (
          <g stroke={palette.feature} strokeWidth="3.8" strokeLinecap="round">
            <line x1="30" y1="42" x2="40" y2="42" />
            <line x1="56" y1="42" x2="66" y2="42" />
          </g>
        ) : eyeStyle === 'dots' ? (
          <g fill={palette.feature}>
            <circle cx="34.5" cy="42" r="4.5" />
            <circle cx="61.5" cy="42" r="4.5" />
          </g>
        ) : eyeStyle === 'arcs' ? (
          <g stroke={palette.feature} strokeWidth="3.8" strokeLinecap="round" fill="none">
            <path d="M29 44 Q34.5 36 40 44" />
            <path d="M56 44 Q61.5 36 67 44" />
          </g>
        ) : eyeStyle === 'wink' ? (
          <g>
            <rect x="31" y="37" width="7" height="10" rx="3.5" fill={palette.feature} />
            <path d="M56 43 Q61.5 37 67 43" stroke={palette.feature} strokeWidth="3.8" strokeLinecap="round" fill="none" />
          </g>
        ) : eyeStyle === 'spark' ? (
          <g fill={palette.feature}>
            <path d="M34.5 36 L36.4 40.1 L40.5 42 L36.4 43.9 L34.5 48 L32.6 43.9 L28.5 42 L32.6 40.1 Z" />
            <path d="M61.5 36 L63.4 40.1 L67.5 42 L63.4 43.9 L61.5 48 L59.6 43.9 L55.5 42 L59.6 40.1 Z" />
          </g>
        ) : (
          <g fill={palette.feature}>
            <rect x="31" y="37" width="7" height="10" rx="3.5" />
            <rect x="58" y="37" width="7" height="10" rx="3.5" />
          </g>
        )}

        {/* Cheeks */}
        {cheekStyle === 'blush' && (
          <g fill="#E08A9B" opacity="0.65">
            <ellipse cx="26" cy="54" rx="5.5" ry="3.2" />
            <ellipse cx="70" cy="54" rx="5.5" ry="3.2" />
          </g>
        )}
        {cheekStyle === 'freckles' && (
          <g fill={palette.feature} opacity="0.55">
            <circle cx="24" cy="52" r="1.4" />
            <circle cx="28" cy="55" r="1.4" />
            <circle cx="24" cy="57" r="1.2" />
            <circle cx="72" cy="52" r="1.4" />
            <circle cx="68" cy="55" r="1.4" />
            <circle cx="72" cy="57" r="1.2" />
          </g>
        )}
        {cheekStyle === 'dots' && (
          <g fill="#E89B4C" opacity="0.85">
            <circle cx="26" cy="54" r="3.2" />
            <circle cx="70" cy="54" r="3.2" />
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
