import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

const STAR_PATH = 'M12 2l2.4 6.6L21 9.5l-5 4.6L17.5 21 12 17.4 6.5 21 8 14.1 3 9.5l6.6-.9z';

interface SparkleProps {
    size: number;
    shape?: 'star' | 'dot';
    className?: string;
    style: CSSProperties;
}

export const Sparkle = ({ size, shape = 'star', className, style }: SparkleProps) => (
    <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox={shape === 'star' ? '0 0 16 16' : '0 0 8 8'}
        fill="currentColor"
        className={cn('absolute motion-safe:animate-twinkle', className)}
        style={style}
    >
        {shape === 'star' ? <path d="M8 0l1.6 6.4L16 8l-6.4 1.6L8 16l-1.6-6.4L0 8l6.4-1.6z" /> : <circle cx="4" cy="4" r="4" />}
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

export const ChristmasTree = () => (
    <svg aria-hidden="true" width="120" height="130" viewBox="0 0 120 130">
        <path d="M60 14l26 36H34z" className="fill-festive-green" />
        <path d="M60 34l36 48H24z" className="fill-festive-green" />
        <path d="M60 60l46 54H14z" className="fill-festive-green" />
        <rect x="53" y="114" width="14" height="12" className="fill-festive-brown" />
        <circle cx="50" cy="44" r="4" className="fill-festive-ornament" />
        <circle cx="70" cy="66" r="4" className="fill-primary" />
        <circle cx="44" cy="74" r="4" className="fill-festive-cream" />
        <circle cx="80" cy="100" r="4" className="fill-festive-ornament" />
        <circle cx="36" cy="104" r="4" className="fill-primary" />
        <circle cx="60" cy="94" r="4" className="fill-festive-cream" />
        <path transform="translate(48 -2)" d={STAR_PATH} className="fill-primary" />
    </svg>
);

const PRESENT_WRAPPINGS = [
    { wrap: 'fill-festive-red', ribbon: 'fill-primary' },
    { wrap: 'fill-primary', ribbon: 'fill-festive-red' },
    { wrap: 'fill-festive-contrast', ribbon: 'fill-festive-red' },
    { wrap: 'fill-festive-teal', ribbon: 'fill-festive-contrast' },
    { wrap: 'fill-festive-red', ribbon: 'fill-festive-contrast' },
];

export const Present = ({ index }: { index: number }) => {
    const { wrap, ribbon } = PRESENT_WRAPPINGS[index % PRESENT_WRAPPINGS.length];
    return (
        <svg aria-hidden="true" width="88" height="88" viewBox="0 0 80 80">
            <path d="M40 22C30 4 14 9 21 20c3 5 12 3 19 2z" className={ribbon} />
            <path d="M40 22C50 4 66 9 59 20c-3 5-12 3-19 2z" className={ribbon} />
            <rect x="10" y="34" width="60" height="40" rx="3" className={wrap} />
            <rect x="6" y="22" width="68" height="14" rx="3" className={wrap} />
            <rect x="10" y="36" width="60" height="4" className="fill-black opacity-[0.18]" />
            <rect x="35" y="22" width="10" height="52" className={ribbon} />
        </svg>
    );
};
