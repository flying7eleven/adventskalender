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
            <div className="relative flex w-full flex-col items-center gap-1.5 sm:w-60 sm:shrink-0">
                <Sparkle size={14} className="text-primary" style={{ left: '8%', top: '6%' }} />
                <Sparkle size={6} shape="dot" className="text-festive-sparkle [animation-delay:1.1s]" style={{ left: '18%', top: '30%' }} />
                <Sparkle size={10} className="text-primary [animation-delay:2.1s]" style={{ left: '12%', top: '52%' }} />
                <Sparkle size={14} className="text-primary [animation-delay:2.1s]" style={{ right: '8%', top: '10%' }} />
                <Sparkle size={6} shape="dot" className="text-festive-sparkle" style={{ right: '18%', top: '34%' }} />
                <Sparkle size={10} className="text-primary [animation-delay:1.1s]" style={{ right: '12%', top: '56%' }} />
                <div className="h-[86px] w-20 [&>svg]:size-full">
                    <ChristmasTree />
                </div>
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.08em] text-gold-ink">{`${localizationContext.translate('calendar.reveal.special_days.christmas_eve')} · ${formattedDate}`}</p>
                <DialogTitle className="text-[40px] leading-none whitespace-nowrap text-gold-ink">{localizationContext.translate('calendar.selected_door.title', [day])}</DialogTitle>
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
