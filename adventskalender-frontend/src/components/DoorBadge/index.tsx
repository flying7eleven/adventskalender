import { cn } from '@/lib/utils';

interface Props {
    day: number;
    className?: string;
}

export const DoorBadge = ({ day, className }: Props) => (
    <div className={cn('flex size-16 shrink-0 items-center justify-center rounded-xl bg-primary font-display text-[34px] font-bold text-primary-foreground', className)}>{day}</div>
);
