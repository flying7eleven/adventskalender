import { MAX_WINNERS_PER_DAY } from '../../api';
import { WinnerCard } from '../../components/WinnerCard';
import { LocalizedText } from '../../components/LocalizedText';
import { useWinnersByDate } from '../../hooks/useWinnersByDate';

export const PastWinnersView = () => {
    const { winners: allWinners, hasLoadError, reload: getWinnersForAllDays } = useWinnersByDate();

    const loadError = (
        <p role="alert" className="text-center text-destructive">
            <LocalizedText translationKey={'winners.load_error'} />
        </p>
    );

    if (allWinners === null) {
        if (hasLoadError) {
            return loadError;
        }
        return (
            <p role="status" className="text-center text-muted-foreground">
                <LocalizedText translationKey={'winners.loading'} />
            </p>
        );
    }

    const sortedDates = Object.keys(allWinners).sort();

    return (
        <>
            {hasLoadError && loadError}
            {sortedDates.length === 0 ? (
                <p className="text-center text-muted-foreground">
                    <LocalizedText translationKey={'winners.empty'} />
                </p>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 auto-rows-fr [&>*]:min-w-[320px]">
                    {sortedDates.map((winningDate) => (
                        <WinnerCard
                            key={`winner-card-${winningDate}`}
                            numberOfMaxSubPackages={MAX_WINNERS_PER_DAY}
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
        </>
    );
};
