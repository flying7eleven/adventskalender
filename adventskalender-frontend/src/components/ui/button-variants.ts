import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
    'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-[18px] [&_svg]:shrink-0',
    {
        variants: {
            variant: {
                default: 'bg-primary font-semibold text-primary-foreground hover:bg-primary/90',
                destructive: 'bg-destructive font-semibold text-destructive-foreground hover:bg-destructive/90',
                outline: 'border border-border bg-transparent text-foreground hover:bg-raised',
                secondary: 'bg-raised text-foreground hover:bg-raised/80',
                ghost: 'text-foreground hover:bg-raised',
                link: 'text-gold-ink underline-offset-4 hover:underline',
            },
            size: {
                default: 'min-h-12 px-[18px]',
                sm: 'h-9 px-3',
                lg: 'min-h-[52px] px-8 text-base',
                icon: 'size-11',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    }
);
