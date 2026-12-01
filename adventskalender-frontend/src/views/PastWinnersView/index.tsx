import { useContext } from 'react';
import { WinnerCard } from '../../components/WinnerCard';
import { LocalizedText } from '../../components/LocalizedText';
import { useWinnersByDate } from '../../hooks/useWinnersByDate';
import { useWinnerLimits, winnerLimitOf } from '../../hooks/useWinnerLimits';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { LAST_RAFFLE_DAY } from '../../utils/raffleDate';

export const PastWinnersView = () => {
    const { winners: allWinners, hasLoadError, reload: getWinnersForAllDays } = useWinnersByDate();
    const { limits, hasLoadError: hasLimitsLoadError } = useWinnerLimits();
    const localizationContext = useContext(LocalizationContext);

    const loadError = (
        <p role="alert" className="text-center text-destructive">
            <LocalizedText translationKey={'winners.load_error'} />
        </p>
    );

    if (allWinners === null || limits === null) {
        if ((allWinners === null && hasLoadError) || (limits === null && hasLimitsLoadError)) {
            return loadError;
        }
        return (
            <p role="status" className="text-center text-muted-foreground">
                <LocalizedText translationKey={'winners.loading'} />
            </p>
        );
    }

    const sortedDates = Object.keys(allWinners).sort().reverse();
    const numberOfWinners = Object.values(allWinners).reduce((sum, winners) => sum + winners.length, 0);

    return (
        <div className="flex flex-col gap-7">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-gold-ink">
                        {localizationContext.translate('winners.heading.eyebrow', [sortedDates.length, LAST_RAFFLE_DAY])}
                    </p>
                    <h1 className="font-display text-[40px] font-bold leading-[1.1]">{localizationContext.translate('winners.heading.title')}</h1>
                </div>
                <p className="text-muted-foreground">{localizationContext.translate('winners.heading.won', [numberOfWinners])}</p>
            </div>
            {hasLoadError && loadError}
            {sortedDates.length === 0 ? (
                <p className="text-center text-muted-foreground">
                    <LocalizedText translationKey={'winners.empty'} />
                </p>
            ) : (
                <div className="flex flex-col gap-2.5">
                    {sortedDates.map((winningDate) => (
                        <WinnerCard
                            key={`winner-card-${winningDate}`}
                            numberOfMaxSubPackages={winnerLimitOf(limits, winningDate)}
                            winningDate={winningDate}
                            listOfWinner={allWinners[winningDate].map((winnerEntry) => ({
                                id: winnerEntry.id,
                                firstName: winnerEntry.first_name,
                                lastName: winnerEntry.last_name,
                                presentIdentifier: winnerEntry.present_identifier,
                            }))}
                            updateWinnerList={getWinnersForAllDays}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};
