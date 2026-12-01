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
        <div className="flex flex-col items-center gap-6 text-center">
            <div className="relative flex w-full flex-col items-center gap-2">
                <Sparkle size={16} className="text-primary" style={{ left: '7%', top: '4%' }} />
                <Sparkle size={8} shape="dot" className="text-festive-sparkle [animation-delay:1.1s]" style={{ left: '15%', top: '29%' }} />
                <Sparkle size={6} shape="dot" className="text-festive-sparkle [animation-delay:2.1s]" style={{ left: '24%', top: '6%' }} />
                <Sparkle size={12} className="text-primary [animation-delay:1.1s]" style={{ left: '31%', top: '39%' }} />
                <Sparkle size={6} shape="dot" className="text-festive-sparkle" style={{ left: '9%', top: '63%' }} />
                <Sparkle size={16} className="text-primary [animation-delay:2.1s]" style={{ right: '7%', top: '11%' }} />
                <Sparkle size={8} shape="dot" className="text-festive-sparkle" style={{ right: '16%', top: '36%' }} />
                <Sparkle size={6} shape="dot" className="text-festive-sparkle [animation-delay:1.1s]" style={{ right: '25%', top: '4%' }} />
                <Sparkle size={12} className="text-primary [animation-delay:2.1s]" style={{ right: '30%', top: '43%' }} />
                <Sparkle size={6} shape="dot" className="text-festive-sparkle [animation-delay:1.1s]" style={{ right: '10%', top: '66%' }} />
                <ChristmasTree />
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.08em] text-gold-ink">{`${localizationContext.translate('calendar.reveal.special_days.christmas_eve')} · ${formattedDate}`}</p>
                <DialogTitle className="text-[clamp(44px,9vw,84px)] leading-none text-gold-ink">{localizationContext.translate('calendar.selected_door.title', [day])}</DialogTitle>
                {winners.length > 0 && (
                    <p className="mt-1 text-[17px] text-muted-foreground">{translateCountedLead(localizationContext.translate, 'calendar.reveal.christmas_eve.lead', winners.length)}</p>
                )}
            </div>
            {winners.length > 0 && (
                <>
                    <ul className="grid w-full grid-cols-[repeat(auto-fit,minmax(136px,1fr))] gap-2.5">
                        {winners.map((winner, index) => (
                            <WinnerTile
                                key={winner.id}
                                winner={winner}
                                illustration={<Present index={index} />}
                                illustrationClassName="size-[88px]"
                                badgeClassName="-right-2.5 -bottom-1.5 rounded-[10px] border-3 border-raised"
                            />
                        ))}
                    </ul>
                    <p className="font-display text-[28px] leading-[1.1] font-bold">{localizationContext.translate('calendar.reveal.christmas_eve.greeting')}</p>
                </>
            )}
        </div>
    );
};
