import { useContext, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { translatePackageLabel } from './translations';
import { LocalizationContext } from '../../provider/LocalizationContext';
import type { WinnerInformation } from '../../api';

interface Props {
    winner: WinnerInformation;
    illustration: ReactNode;
    illustrationClassName: string;
    badgeClassName: string;
}

export const WinnerTile = ({ winner, illustration, illustrationClassName, badgeClassName }: Props) => {
    const localizationContext = useContext(LocalizationContext);

    return (
        <li className="flex flex-col items-center gap-2.5 rounded-[14px] bg-raised px-2.5 pt-[18px] pb-4">
            <div className={cn('relative', illustrationClassName)}>
                {illustration}
                <span className={cn('absolute flex size-[34px] items-center justify-center bg-primary font-display text-xl font-bold text-primary-foreground', badgeClassName)}>
                    {winner.presentIdentifier || '–'}
                </span>
            </div>
            <span className="font-display text-[19px] leading-tight font-medium">
                {winner.firstName} {winner.lastName}
            </span>
            <span className="text-[13px] text-muted-foreground">{translatePackageLabel(localizationContext.translate, winner.presentIdentifier)}</span>
        </li>
    );
};
