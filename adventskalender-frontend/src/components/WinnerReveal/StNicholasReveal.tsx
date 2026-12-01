import { useContext } from 'react';
import { DialogTitle } from '@/components/ui/dialog';
import { Boot, Mitre, Sparkle } from './illustrations';
import { translateCountedLead } from './translations';
import { WinnerTile } from './WinnerTile';
import { LocalizationContext } from '../../provider/LocalizationContext';
import type { WinnerInformation } from '../../api';

interface Props {
    day: number;
    formattedDate: string;
    winners: WinnerInformation[];
}

export const StNicholasReveal = ({ day, formattedDate, winners }: Props) => {
    const localizationContext = useContext(LocalizationContext);

    return (
        <div className="flex flex-col gap-5 text-center sm:flex-row sm:items-center sm:gap-8">
            {/* the band cancels the dialog padding to run along the top edge on narrow screens, and is a panel beside the winners otherwise */}
            <div className="relative -mx-8 -mt-8 flex flex-col items-center gap-1.5 self-stretch bg-festive-band px-8 pt-7 pb-6 text-festive-band-foreground sm:mx-0 sm:mt-0 sm:w-72 sm:shrink-0 sm:justify-center sm:rounded-2xl sm:px-5 sm:py-7">
                {/* the sparkles stay beside the mitre, clear of the door title */}
                <div className="relative flex w-full justify-center">
                    <Sparkle size={14} className="text-primary" style={{ left: '10%', top: '10%' }} />
                    <Sparkle size={10} className="[animation-delay:1.1s]" style={{ left: '22%', top: '70%' }} />
                    <Sparkle size={12} className="text-primary [animation-delay:1.1s]" style={{ right: '12%', top: '62%' }} />
                    <Sparkle size={10} style={{ right: '20%', top: '0%' }} />
                    <div className="h-11 w-10 [&>svg]:size-full">
                        <Mitre />
                    </div>
                </div>
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.08em]">{`${localizationContext.translate('calendar.reveal.special_days.st_nicholas')} · ${formattedDate}`}</p>
                <DialogTitle className="text-[36px] leading-none whitespace-nowrap text-primary">{localizationContext.translate('calendar.selected_door.title', [day])}</DialogTitle>
                {winners.length > 0 && <p className="text-[15px]">{translateCountedLead(localizationContext.translate, 'calendar.reveal.st_nicholas.lead', winners.length)}</p>}
            </div>
            {winners.length > 0 && (
                <ul className="grid w-full grid-cols-1 gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(184px,1fr))]">
                    {winners.map((winner) => (
                        <WinnerTile key={winner.id} winner={winner} illustration={<Boot />} illustrationClassName="h-11 w-8" badgeClassName="top-3.5 left-1.5 rounded" />
                    ))}
                </ul>
            )}
        </div>
    );
};
