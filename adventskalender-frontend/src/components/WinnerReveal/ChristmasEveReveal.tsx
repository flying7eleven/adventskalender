import { useContext } from 'react';
import { DialogTitle } from '@/components/ui/dialog';
import { ChristmasTree, Present, Sparkle } from './illustrations';
import { translateCountedLead } from './translations';
import { WinnerTile } from './WinnerTile';
import { LocalizationContext } from '../../provider/LocalizationContext';
import type { WinnerInformation } from '../../api';

interface Props {
    day: number;
    formattedDate: string;
    winners: WinnerInformation[];
}

export const ChristmasEveReveal = ({ day, formattedDate, winners }: Props) => {
    const localizationContext = useContext(LocalizationContext);

    return (
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:gap-8">
            <div className="relative flex w-full flex-col items-center gap-1.5 sm:w-64 sm:shrink-0">
                {/* the sparkles stay beside the tree, clear of the door title */}
                <div className="relative flex w-full justify-center">
                    <Sparkle size={14} className="text-primary" style={{ left: '8%', top: '8%' }} />
                    <Sparkle size={6} shape="dot" className="text-festive-sparkle [animation-delay:1.1s]" style={{ left: '22%', top: '44%' }} />
                    <Sparkle size={10} className="text-primary [animation-delay:2.1s]" style={{ left: '12%', top: '78%' }} />
                    <Sparkle size={14} className="text-primary [animation-delay:2.1s]" style={{ right: '8%', top: '14%' }} />
                    <Sparkle size={6} shape="dot" className="text-festive-sparkle" style={{ right: '22%', top: '50%' }} />
                    <Sparkle size={10} className="text-primary [animation-delay:1.1s]" style={{ right: '12%', top: '82%' }} />
                    <div className="h-[86px] w-20 [&>svg]:size-full">
                        <ChristmasTree />
                    </div>
                </div>
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.08em] text-gold-ink">{`${localizationContext.translate('calendar.reveal.special_days.christmas_eve')} · ${formattedDate}`}</p>
                <DialogTitle className="text-[36px] leading-none whitespace-nowrap text-gold-ink">{localizationContext.translate('calendar.selected_door.title', [day])}</DialogTitle>
                {winners.length > 0 && (
                    <>
                        <p className="text-[15px] text-muted-foreground">{translateCountedLead(localizationContext.translate, 'calendar.reveal.christmas_eve.lead', winners.length)}</p>
                        <p className="mt-1 font-display text-[22px] leading-[1.1] font-bold">{localizationContext.translate('calendar.reveal.christmas_eve.greeting')}</p>
                    </>
                )}
            </div>
            {winners.length > 0 && (
                <ul className="grid w-full grid-cols-1 gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(184px,1fr))]">
                    {winners.map((winner, index) => (
                        <WinnerTile
                            key={winner.id}
                            winner={winner}
                            illustration={<Present index={index} />}
                            illustrationClassName="size-10"
                            badgeClassName="-right-1.5 -bottom-1 rounded border-2 border-raised"
                        />
                    ))}
                </ul>
            )}
        </div>
    );
};
