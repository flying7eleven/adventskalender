import { cn } from '@/lib/utils';

interface Props {
    className?: string;
    filled?: boolean;
}

export const BrandStar = ({ className, filled = false }: Props) => (
    <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={cn('size-6 text-gold-ink', className)}
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={filled ? 1.2 : 1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        <path d="M12 2l2.4 6.6L21 9.5l-5 4.6L17.5 21 12 17.4 6.5 21 8 14.1 3 9.5l6.6-.9z" />
    </svg>
);
