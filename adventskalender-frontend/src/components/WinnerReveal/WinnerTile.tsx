import { useContext, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { translatePackageLabel } from './translations';
import { LocalizationContext } from '../../provider/LocalizationContext';
import type { WinnerInformation } from '../../api';

interface Props {
    winner: WinnerInformation;
    illustration: ReactNode;
    // the illustration scales to the size given here
    illustrationClassName: string;
    badgeClassName: string;
}

// the illustration sits beside the name, so that many winners still fit into a low screenshot
export const WinnerTile = ({ winner, illustration, illustrationClassName, badgeClassName }: Props) => {
    const localizationContext = useContext(LocalizationContext);

    return (
        <li className="flex items-center gap-3 rounded-lg bg-raised py-1.5 pr-3 pl-2 text-left">
            <div className={cn('relative shrink-0 [&>svg]:size-full', illustrationClassName)}>
                {illustration}
                <span className={cn('absolute flex size-5 items-center justify-center bg-primary font-display text-xs font-bold text-primary-foreground', badgeClassName)}>
                    {winner.presentIdentifier || '–'}
                </span>
            </div>
            <div className="flex min-w-0 flex-col">
                <span className="font-display text-sm leading-tight font-medium">
                    {winner.firstName} {winner.lastName}
                </span>
                <span className="text-xs text-muted-foreground">{translatePackageLabel(localizationContext.translate, winner.presentIdentifier)}</span>
            </div>
        </li>
    );
};
