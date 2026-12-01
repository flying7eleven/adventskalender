import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

const STAR_PATH = 'M12 2l2.4 6.6L21 9.5l-5 4.6L17.5 21 12 17.4 6.5 21 8 14.1 3 9.5l6.6-.9z';

interface SparkleProps {
    size: number;
    className?: string;
    style: CSSProperties;
}

export const Sparkle = ({ size, className, style }: SparkleProps) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={cn('absolute motion-safe:animate-twinkle', className)} style={style}>
        <path d="M8 0l1.6 6.4L16 8l-6.4 1.6L8 16l-1.6-6.4L0 8l6.4-1.6z" />
    </svg>
);

export const Mitre = () => (
    <svg aria-hidden="true" width="48" height="56" viewBox="0 0 48 56" fill="none" strokeLinejoin="round">
        <path d="M24 2C14 12 9 23 9 38h30C39 23 34 12 24 2z" className="fill-primary" />
        <path d="M24 12v18M17 20h14" className="stroke-festive-band" strokeWidth="3" strokeLinecap="round" />
        <rect x="7" y="38" width="34" height="10" rx="2" className="fill-festive-cream" />
        <path d="M15 48v6M33 48v6" className="stroke-festive-cream" strokeWidth="4" strokeLinecap="round" />
    </svg>
);

export const Boot = () => (
    <svg aria-hidden="true" width="84" height="114" viewBox="0 -14 72 98">
        <circle cx="25" cy="2" r="8" className="fill-festive-orange" />
        <path transform="translate(30 -14) scale(0.8)" d={STAR_PATH} className="fill-primary" />
        <path d="M18 12h28v34c0 4 3 6 8 7 8 2 12 6 12 13v6H18z" className="fill-festive-red" />
        <rect x="16" y="70" width="52" height="6" rx="3" className="fill-festive-red-dark" />
        <rect x="13" y="4" width="38" height="14" rx="7" className="fill-festive-cream stroke-festive-cream-edge" strokeWidth="1.5" />
    </svg>
);
