import { useContext } from 'react';
import { DialogTitle } from '@/components/ui/dialog';
import { ChristmasTree, Present, Sparkle } from './illustrations';
import { translateCountedLead, translatePackageLabel } from './translations';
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
                            <li key={winner.id} className="flex flex-col items-center gap-2.5 rounded-[14px] bg-raised px-2.5 pt-[18px] pb-4">
                                <div className="relative size-[88px]">
                                    <Present index={index} />
                                    <span className="absolute -right-2.5 -bottom-1.5 flex size-[34px] items-center justify-center rounded-[10px] border-3 border-raised bg-primary font-display text-xl font-bold text-primary-foreground">
                                        {winner.presentIdentifier || '–'}
                                    </span>
                                </div>
                                <span className="font-display text-[19px] leading-tight font-medium">
                                    {winner.firstName} {winner.lastName}
                                </span>
                                <span className="text-[13px] text-muted-foreground">{translatePackageLabel(localizationContext.translate, winner.presentIdentifier)}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="font-display text-[28px] leading-[1.1] font-bold">{localizationContext.translate('calendar.reveal.christmas_eve.greeting')}</p>
                </>
            )}
        </div>
    );
};
