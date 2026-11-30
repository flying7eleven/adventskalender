import { OutlinedCard } from '../../components/OutlinedCard';
import { DoorGrid } from '../../components/DoorGrid';
import { PickNewWinner } from '../../components/PickNewWinner';
import { ApiAuthExpiredError, ApiResponseError, apiFetch, MAX_WINNERS_PER_DAY, ParticipantCount, WinnerInformation } from '../../api';
import { useContext, useEffect, useState } from 'react';
import { useAuthentication } from '../../hooks/useAuthentication';
import { useWinnersByDate } from '../../hooks/useWinnersByDate';
import { useNavigate } from 'react-router';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { WinnerDialog } from '../../dialogs/WinnerDialog';
import { UnknownErrorDialog } from '../../dialogs/UnknownErrorDialog';
import { toast } from 'sonner';
import { NoParticipantsErrorDialog } from '../../dialogs/NoParticipantsErrorDialog';
import { ParticipantCountSchema, ParticipantArraySchema } from '../../schemas';
import { FIRST_RAFFLE_DAY, formatRaffleDay, getDefaultRaffleDay, getRaffleYear, LAST_RAFFLE_DAY } from '../../utils/raffleDate';

export const CalendarView = () => {
    const [participantCount, setParticipantCount] = useState<ParticipantCount>({ number_of_participants: 0, number_of_participants_won: 0, number_of_participants_still_in_raffle: 0 });
    const [loadingNewWinner, setLoadingNewWinner] = useState<boolean>(false);
    const [isLastWinnerDialogOpen, setIsLastWinnerDialogOpen] = useState<boolean>(false);
    const localizationContext = useContext(LocalizationContext);
    const { winners: winnersByDate, reload: reloadWinners } = useWinnersByDate();
    const auth = useAuthentication();
    const navigate = useNavigate();
    const [selectedDay, setSelectedDay] = useState<number>(getDefaultRaffleDay);
    const [lastWinners, setLastWinners] = useState<WinnerInformation[]>([]);
    const [isUnknownErrorDialogOpen, setIsUnknownErrorDialogOpen] = useState(false);
    const [isNoParticipantsErrorDialogOpen, setIsNoParticipantsErrorDialogOpen] = useState(false);

    const logoutUser = () => {
        auth.signout(() => navigate('/'));
    };

    const handleDateSelectionChange = (newDay: number) => {
        setSelectedDay(newDay);
    };

    const handleWinnerDialogVisibilityChange = (shouldBeOpen: boolean) => {
        reloadWinners();
        updateParticipantCounters();
        setIsLastWinnerDialogOpen(shouldBeOpen);
    };

    const updateParticipantCounters = () => {
        // if we are not authenticated, skip fetching the infos
        if (!auth.isAuthenticated) {
            return;
        }

        // since we are authenticated, we can query the backend for the participant count
        apiFetch('/participants/count', ParticipantCountSchema)
            .then(setParticipantCount)
            .catch((error: unknown) => {
                if (error instanceof ApiAuthExpiredError) {
                    logoutUser();
                }
            });
    };

    useEffect(() => {
        updateParticipantCounters();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const getSelectedDateAsString = () => formatRaffleDay(selectedDay);

    const winnersOnSelectedDay = winnersByDate?.[getSelectedDateAsString()]?.length ?? 0;

    const getNumberOfWinnersToPick = (winnersOnThisDay: number) => {
        return MAX_WINNERS_PER_DAY - winnersOnThisDay;
    };

    const pickMultipleNewWinner = (winnersOnThisDay: number) => {
        // first we have to set the button into a loading state, so the user cannot fetch another winner until we are
        // done processing the first request
        setLoadingNewWinner(true);

        // determine the number of winners which are missing for that day
        const winnersStillToPick = getNumberOfWinnersToPick(winnersOnThisDay);
        if (winnersStillToPick <= 0) {
            setLoadingNewWinner(false);
            return;
        }

        // Don't try to pick more winners than there are eligible participants
        const actualWinnersToPick = Math.min(winnersStillToPick, participantCount.number_of_participants_still_in_raffle);
        if (actualWinnersToPick <= 0) {
            setLoadingNewWinner(false);
            return;
        }

        // try to pick a new winner from the backend
        apiFetch(`/participants/pick/${actualWinnersToPick}/for/${getSelectedDateAsString()}`, ParticipantArraySchema, { method: 'POST' })
            .then((pickedWinners) => {
                // setup the dialog for the picked winners and return ensure the dialog is shown to the user, ...
                const mappedWinners = pickedWinners.map((element) => {
                    return { id: element.id, firstName: element.first_name, lastName: element.last_name, presentIdentifier: element.present_identifier };
                });
                setLastWinners(mappedWinners);
                setIsLastWinnerDialogOpen(true);

                // the last step is to ensure the counters will get updated
                updateParticipantCounters();
                reloadWinners();
            })
            .catch((error: unknown) => {
                // if it seems that we are not authorized, invalidate the token. By invalidating the token,
                // the user should automatically be redirected to the login page
                if (error instanceof ApiAuthExpiredError) {
                    logoutUser();
                    return;
                }

                // if there are already the maximum number of winners on the day, the backend refuses to pick more
                // winners. Show a message to the user and update the winner counter to reflect the actual value
                if (error instanceof ApiResponseError && error.status === 409) {
                    toast.error(localizationContext.translate('calendar.dialogs.max_winners_per_day'), {
                        duration: 6000,
                    });
                    reloadWinners();
                    return;
                }

                // if the status was 404, we do not have any participants left in the raffle which can be picked. Show
                // a dialog to the user which indicates that
                if (error instanceof ApiResponseError && error.status === 404) {
                    setIsNoParticipantsErrorDialogOpen(true);
                    return;
                }

                // in all other cases, we expect that there was an unknown error. We indicate that to the user by showing
                // a proper error dialog
                setIsUnknownErrorDialogOpen(true);
            })
            .finally(() => {
                // re-enable the button, so the user can select another winner
                setLoadingNewWinner(false);
            });
    };

    const checkPicking = () => {
        pickMultipleNewWinner(winnersOnSelectedDay);
    };

    const winnerCounts: Partial<Record<number, number>> = {};
    for (let day = FIRST_RAFFLE_DAY; day <= LAST_RAFFLE_DAY; day++) {
        winnerCounts[day] = winnersByDate?.[formatRaffleDay(day)]?.length ?? 0;
    }

    return (
        <>
            <WinnerDialog
                date={getSelectedDateAsString()}
                numberOfMaxSubPackages={MAX_WINNERS_PER_DAY}
                winner={lastWinners}
                isOpen={isLastWinnerDialogOpen}
                setDialogOpenStateFunction={handleWinnerDialogVisibilityChange}
            />
            <UnknownErrorDialog isOpen={isUnknownErrorDialogOpen} setDialogOpenStateFunction={setIsUnknownErrorDialogOpen} />
            <NoParticipantsErrorDialog isOpen={isNoParticipantsErrorDialogOpen} setDialogOpenStateFunction={setIsNoParticipantsErrorDialogOpen} />
            <div className="flex flex-wrap items-start gap-10">
                <section className="flex min-w-0 grow-[999] basis-[560px] flex-col gap-7">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-gold-ink">{localizationContext.translate('calendar.heading.eyebrow', [getRaffleYear()])}</p>
                            <h1 className="font-display text-[40px] font-bold leading-[1.1]">{localizationContext.translate('calendar.heading.title')}</h1>
                        </div>
                        <p className="max-w-[280px] text-muted-foreground">{localizationContext.translate('calendar.heading.lead')}</p>
                    </div>
                    <DoorGrid selectedDay={selectedDay} winnerCounts={winnerCounts} maxWinners={MAX_WINNERS_PER_DAY} onSelectDay={handleDateSelectionChange} />
                </section>
                <aside className="flex min-w-0 grow basis-[340px] flex-col gap-5">
                    <OutlinedCard
                        headline={localizationContext.translate('calendar.cards.pick_new_winner.title')}
                        value={
                            <div className="my-4 flex flex-col gap-4">
                                <PickNewWinner
                                    isEnabled={winnersByDate !== null && getNumberOfWinnersToPick(winnersOnSelectedDay) > 0}
                                    isLoadingNewWinner={loadingNewWinner}
                                    onRequestWinner={checkPicking}
                                    label={localizationContext.translate('calendar.pick_winner_button')}
                                />
                            </div>
                        }
                        description={localizationContext.translate('calendar.cards.pick_new_winner.description', [winnersOnSelectedDay])}
                    />
                    <OutlinedCard
                        headline={localizationContext.translate('calendar.cards.total.title')}
                        value={`${participantCount.number_of_participants}`}
                        description={localizationContext.translate('calendar.cards.total.description')}
                    />
                    <OutlinedCard
                        headline={localizationContext.translate('calendar.cards.won.title')}
                        value={`${participantCount.number_of_participants_won}`}
                        description={localizationContext.translate('calendar.cards.won.description')}
                    />
                    <OutlinedCard
                        headline={localizationContext.translate('calendar.cards.eligible.title')}
                        value={`${participantCount.number_of_participants_still_in_raffle}`}
                        description={localizationContext.translate('calendar.cards.eligible.description')}
                    />
                </aside>
            </div>
        </>
    );
};
