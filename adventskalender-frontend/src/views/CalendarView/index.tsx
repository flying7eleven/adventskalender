import { ParticipantsCard } from '../../components/ParticipantsCard';
import { DoorGrid } from '../../components/DoorGrid';
import { SelectedDoorCard } from '../../components/SelectedDoorCard';
import { ApiAuthExpiredError, ApiResponseError, apiFetch, ParticipantCount, WinnerInformation } from '../../api';
import { useContext, useEffect, useState } from 'react';
import { useAuthentication } from '../../hooks/useAuthentication';
import { useWinnersByDate } from '../../hooks/useWinnersByDate';
import { useWinnerLimits, winnerLimitOf } from '../../hooks/useWinnerLimits';
import { useNavigate } from 'react-router';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { WinnerDialog } from '../../dialogs/WinnerDialog';
import { UnknownErrorDialog } from '../../dialogs/UnknownErrorDialog';
import { toast } from 'sonner';
import { NoParticipantsErrorDialog } from '../../dialogs/NoParticipantsErrorDialog';
import { ParticipantCountSchema, ParticipantArraySchema } from '../../schemas';
import { formatRaffleDay, getDefaultRaffleDay, getRaffleYear, RAFFLE_DAYS } from '../../utils/raffleDate';

export const CalendarView = () => {
    const [participantCount, setParticipantCount] = useState<ParticipantCount | null>(null);
    const [hasCountLoadError, setHasCountLoadError] = useState<boolean>(false);
    const [loadingNewWinner, setLoadingNewWinner] = useState<boolean>(false);
    const [isLastWinnerDialogOpen, setIsLastWinnerDialogOpen] = useState<boolean>(false);
    const localizationContext = useContext(LocalizationContext);
    const { winners: winnersByDate, hasLoadError: hasWinnersLoadError, reload: reloadWinners } = useWinnersByDate();
    const { limits, hasLoadError: hasLimitsLoadError, reload: reloadLimits } = useWinnerLimits();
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
            .then((count) => {
                setParticipantCount(count);
                setHasCountLoadError(false);
            })
            .catch((error: unknown) => {
                if (error instanceof ApiAuthExpiredError) {
                    logoutUser();
                    return;
                }
                setHasCountLoadError(true);
            });
    };

    useEffect(() => {
        updateParticipantCounters();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const getSelectedDateAsString = () => formatRaffleDay(selectedDay);

    const selectedDayWinners = winnersByDate?.[getSelectedDateAsString()] ?? [];
    const winnersOnSelectedDay = selectedDayWinners.length;
    // the door card and the picking only show once the limits arrived, so the fallback is never offered
    const selectedDayLimit = limits ? winnerLimitOf(limits, getSelectedDateAsString()) : 0;

    const getNumberOfWinnersToPick = (winnersOnThisDay: number) => {
        return selectedDayLimit - winnersOnThisDay;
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
        const actualWinnersToPick = Math.min(winnersStillToPick, participantCount?.number_of_participants_still_in_raffle ?? 0);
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

                // the day is full or an admin lowered its number of winners meanwhile, so the backend refuses to pick
                // more winners. Show a message to the user and update the winners and limits to the actual values
                if (error instanceof ApiResponseError && error.status === 409) {
                    toast.error(localizationContext.translate('calendar.dialogs.max_winners_per_day'), {
                        duration: 6000,
                    });
                    reloadWinners();
                    reloadLimits();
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

    const winnerCounts = Object.fromEntries(RAFFLE_DAYS.map((day) => [day, winnersByDate?.[formatRaffleDay(day)]?.length ?? 0]));
    const winnerLimits = limits && Object.fromEntries(RAFFLE_DAYS.map((day) => [day, winnerLimitOf(limits, formatRaffleDay(day))]));

    return (
        <>
            <WinnerDialog
                date={getSelectedDateAsString()}
                numberOfMaxSubPackages={selectedDayLimit}
                winner={lastWinners}
                existingPackages={selectedDayWinners
                    .filter((winner) => !lastWinners.some((newWinner) => newWinner.id === winner.id))
                    .flatMap((winner) => (winner.present_identifier ? [winner.present_identifier] : []))}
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
                    {hasWinnersLoadError && (
                        <p role="alert" className="text-destructive">
                            {localizationContext.translate('winners.load_error')}
                        </p>
                    )}
                    {winnerLimits ? (
                        <DoorGrid selectedDay={selectedDay} winnerCounts={winnerCounts} winnerLimits={winnerLimits} onSelectDay={handleDateSelectionChange} />
                    ) : hasLimitsLoadError ? (
                        <p role="alert" className="text-destructive">
                            {localizationContext.translate('calendar.limits.load_error')}
                        </p>
                    ) : (
                        <p role="status" className="text-muted-foreground">
                            {localizationContext.translate('calendar.limits.loading')}
                        </p>
                    )}
                </section>
                <aside className="flex min-w-0 grow basis-[420px] flex-col gap-5">
                    {winnerLimits && (
                        <SelectedDoorCard
                            day={selectedDay}
                            winners={selectedDayWinners}
                            maxWinners={selectedDayLimit}
                            canPick={winnersByDate !== null && participantCount !== null}
                            isPicking={loadingNewWinner}
                            onPick={checkPicking}
                        />
                    )}
                    {hasCountLoadError && (
                        <p role="alert" className="text-destructive">
                            {localizationContext.translate('calendar.participants.load_error')}
                        </p>
                    )}
                    <ParticipantsCard
                        total={participantCount?.number_of_participants ?? 0}
                        won={participantCount?.number_of_participants_won ?? 0}
                        eligible={participantCount?.number_of_participants_still_in_raffle ?? 0}
                    />
                </aside>
            </div>
        </>
    );
};
