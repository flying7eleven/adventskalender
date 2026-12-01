import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { LocalizedText } from '../../components/LocalizedText';
import { DoorBadge } from '../../components/DoorBadge';
import { PackagePicker } from '../../components/PackagePicker';
import { WinnerReveal } from '../../components/WinnerReveal';
import { getRevealDialogClassName } from '../../components/WinnerReveal/dialogClassName';
import { useContext, useRef, useState } from 'react';
import { format, parse } from 'date-fns';
import { useAuthentication } from '../../hooks/useAuthentication';
import { useNavigate } from 'react-router';
import { ApiAuthExpiredError, ApiResponseError, apiFetch, WinnerInformation } from '../../api.ts';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { Participant, ParticipantSchema } from '../../schemas';
import { getPackageLetters } from '../../utils/packages';
import { toast } from 'sonner';
import { z } from 'zod';
import { cn } from '@/lib/utils';

type PackageSelectionError = 'missing' | 'failed';

interface Props {
    winner: WinnerInformation[];
    existingPackages: string[];
    numberOfMaxSubPackages: number;
    date: string;
    isOpen: boolean;
    setDialogOpenStateFunction: (shouldBeOpen: boolean) => void;
}

export const WinnerDialog = (props: Props) => {
    const auth = useAuthentication();
    const navigate = useNavigate();
    const localizationContext = useContext(LocalizationContext);
    const [activeStep, setActiveStep] = useState(0);
    const [packageSelections, setPackageSelections] = useState<Record<string, string>>({});
    const [fetchedWinners, setFetchedWinners] = useState<Participant[]>([]);
    const winnersRequestIdRef = useRef<number>(0);
    const [winnersStatus, setWinnersStatus] = useState<'ready' | 'loading' | 'failed'>('ready');
    const [packageSelectionErrorStates, setPackageSelectionErrorStates] = useState<Record<string, PackageSelectionError | false>>({});
    const [unpickedWinnerIds, setUnpickedWinnerIds] = useState<number[]>([]);
    const [isRevealed, setIsRevealed] = useState<boolean>(false);
    const [savingWinnerIds, setSavingWinnerIds] = useState<number[]>([]);
    const remainingWinners = props.winner.filter((currentWinner) => !unpickedWinnerIds.includes(currentWinner.id));
    const USABLE_PACKAGE_ALPHABET = getPackageLetters(props.numberOfMaxSubPackages);
    const winningDate = parse(props.date, 'yyyy-MM-dd', new Date());
    const formattedWinningDate = format(winningDate, localizationContext.translate('calendar.dialogs.new_winners.date_format'), { locale: localizationContext.dateLocale });

    const allSubPackagesAreSelected = () => {
        // ensure we have selected a package for each winner
        if (remainingWinners.some((currentWinner) => packageSelections[currentWinner.id] === undefined)) {
            return false;
        }

        // a winner in an error state can still proceed: one of the reasons can be that a user re-picked a winner and
        // selected a free package for him or her and then proceeded to select an already taken package. The control gets
        // into an error state the user cannot recover from. If this happens, we can ignore the error state since a valid
        // package was selected for the user
        return remainingWinners.every((currentWinner) => {
            const selectedPackage = packageSelections[currentWinner.id];
            return !packageSelectionErrorStates[currentWinner.id] || (selectedPackage.length == 1 && USABLE_PACKAGE_ALPHABET.includes(selectedPackage));
        });
    };

    const markPackagesNotSelectedAsError = () => {
        // get a copy of the currently selected packages and the error states
        const previouslySelectedPackages = Object.assign({}, packageSelections); // recreate the json object so React sees a change
        const previousErrorStates = Object.assign({}, packageSelectionErrorStates); // recreate the json object so React sees a change

        // for each not-selected package / participant, mark the field as 'error'
        // eslint-disable-next-line no-prototype-builtins
        remainingWinners.filter((currentWinner) => !previouslySelectedPackages.hasOwnProperty(currentWinner.id)).forEach((winnerNotFound) => (previousErrorStates[winnerNotFound.id] = 'missing'));

        // set the new error states
        setPackageSelectionErrorStates(previousErrorStates);
    };

    const handleDialogClose = () => {
        setActiveStep(0);
        setIsRevealed(false);
        setPackageSelections({});
        setPackageSelectionErrorStates({});
        setUnpickedWinnerIds([]);
        setFetchedWinners([]);
        setWinnersStatus('ready');
        setSavingWinnerIds([]);
        props.setDialogOpenStateFunction(false);
    };

    const handleDialogNextPage = () => {
        if (!allSubPackagesAreSelected()) {
            markPackagesNotSelectedAsError();
            return;
        }
        prepareWinnerData(remainingWinners.length < props.numberOfMaxSubPackages);
        setActiveStep(activeStep + 1);
        setIsRevealed(true);
    };

    // winners who were already presented stay winners, so cancelling only works before the first reveal
    const handleDialogCancelClick = () => {
        if (isRevealed) {
            handleDialogClose();
            return;
        }
        unselectAllWinnersForDay();
    };

    const handleFillPackageSelectionAutomatically = () => {
        if (__DEV__) {
            const selectedPackages: Record<string, string> = {};
            const freePackages = USABLE_PACKAGE_ALPHABET.filter((letter) => !props.existingPackages.includes(letter));
            remainingWinners
                .map((currentWinner) => currentWinner.id)
                .forEach((id, index) => {
                    selectedPackages[id.toString()] = freePackages[index];
                    selectPackageForUser(id, selectedPackages[id.toString()], false);
                });
            setPackageSelections(selectedPackages);
        }
    };

    const logoutUser = () => {
        auth.signout(() => navigate('/'));
    };

    const unselectAllWinnersForDay = () => {
        // if we are not authenticated, skip fetching the infos
        if (!auth.isAuthenticated) {
            return;
        }

        const winnerIds = remainingWinners.map((currentWinner) => currentWinner.id);

        Promise.allSettled(winnerIds.map((winnerId) => apiFetch(`/participants/won/${winnerId}`, { method: 'DELETE' }))).then((results) => {
            const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
            if (failures.length === 0) {
                handleDialogClose();
                return;
            }
            if (failures.some((failure) => failure.reason instanceof ApiAuthExpiredError)) {
                logoutUser();
                return;
            }
            const newlyUnpickedIds = winnerIds.filter((_, index) => results[index].status === 'fulfilled');
            setUnpickedWinnerIds((previousIds) => [...previousIds, ...newlyUnpickedIds]);
            toast.error(localizationContext.translate('calendar.dialogs.new_winners.error_unpick'), {
                duration: 6000,
            });
        });
    };

    const selectPackageForUser = (userId: number, packageValue: string, doUpdateState: boolean = true) => {
        // if we are not authenticated, skip fetching the infos
        if (!auth.isAuthenticated) {
            return;
        }

        // since we have a token, we can update the package selection for the given user id; the picker of the winner stays
        // blocked until the backend answered, so two quick selections cannot be stored in a different order than shown
        if (doUpdateState) {
            setSavingWinnerIds((previousIds) => [...previousIds, userId]);
        }
        apiFetch(`/participants/${userId}`, { method: 'PUT', body: { package: packageValue } })
            .then(() => {
                if (doUpdateState) {
                    setPackageSelections((previousSelections) => ({ ...previousSelections, [userId]: packageValue }));
                    setPackageSelectionErrorStates((previousErrorStates) => ({ ...previousErrorStates, [userId]: false }));
                }
            })
            .catch((error: unknown) => {
                // if it seems that we are not authorized, invalidate the token. By invalidating the token,
                // the user should automatically be redirected to the login page
                if (error instanceof ApiAuthExpiredError) {
                    logoutUser();
                }
                if (error instanceof ApiResponseError && error.status === 409) {
                    toast.error(localizationContext.translate('calendar.dialogs.new_winners.error_package_taken'), { duration: 6000 });
                }
                if (error instanceof ApiResponseError && error.status === 422) {
                    toast.error(localizationContext.translate('calendar.dialogs.new_winners.table.error_package_selection'), { duration: 6000 });
                }
                if (doUpdateState) {
                    setPackageSelectionErrorStates((previousErrorStates) => ({ ...previousErrorStates, [userId]: 'failed' }));
                }
            })
            .finally(() => {
                if (doUpdateState) {
                    setSavingWinnerIds((previousIds) => previousIds.filter((id) => id !== userId));
                }
            });
    };

    const prepareWinnerData = (refetchWinners: boolean) => {
        // the result of an earlier draw must not show while or after the winners of this draw load
        const requestId = ++winnersRequestIdRef.current;
        setFetchedWinners([]);
        if (!refetchWinners) {
            setWinnersStatus('ready');
            return;
        }
        setWinnersStatus('loading');
        apiFetch(`/participants/won/${props.date}`, z.array(ParticipantSchema))
            .then((winners) => {
                if (requestId === winnersRequestIdRef.current) {
                    setFetchedWinners(winners);
                    setWinnersStatus('ready');
                }
            })
            .catch((error: unknown) => {
                // if it seems that we are not authorized, invalidate the token. By invalidating the token,
                // the user should automatically be redirected to the login page
                if (error instanceof ApiAuthExpiredError) {
                    logoutUser();
                }
                if (requestId === winnersRequestIdRef.current) {
                    setWinnersStatus('failed');
                }
            });
    };

    const summarizedWinners: WinnerInformation[] =
        fetchedWinners.length > 0
            ? fetchedWinners.map((winner) => ({ id: winner.id, firstName: winner.first_name, lastName: winner.last_name, presentIdentifier: winner.present_identifier }))
            : remainingWinners.map((winner) => ({ ...winner, presentIdentifier: packageSelections[winner.id] }));

    return (
        <Dialog open={props.isOpen} onOpenChange={(open) => !open && (activeStep === 0 ? handleDialogCancelClick() : handleDialogClose())}>
            <DialogContent
                className={cn('max-h-[90vh] max-w-[720px] overflow-y-auto', activeStep === 1 && getRevealDialogClassName(props.date))}
                onEscapeKeyDown={(event) => event.preventDefault()}
                onPointerDownOutside={(event) => event.preventDefault()}
                onInteractOutside={(event) => event.preventDefault()}
            >
                {activeStep === 0 ? (
                    <DialogHeader className="gap-6 text-left">
                        <div className="flex items-center gap-4">
                            <DoorBadge day={winningDate.getDate()} />
                            <div>
                                <p className="mb-0.5 text-xs font-semibold uppercase tracking-[0.08em] text-gold-ink">
                                    {localizationContext.translate('calendar.dialogs.new_winners.step', [1, formattedWinningDate])}
                                </p>
                                <DialogTitle>
                                    <LocalizedText translationKey={'calendar.dialogs.new_winners.title'} />
                                </DialogTitle>
                            </div>
                        </div>
                        <DialogDescription>
                            <LocalizedText translationKey={'calendar.dialogs.new_winners.text'} />
                        </DialogDescription>
                    </DialogHeader>
                ) : (
                    // a partial list would show a wrong count, so the winners appear once all of them have loaded
                    <WinnerReveal date={props.date} winners={winnersStatus === 'ready' ? summarizedWinners : []} />
                )}
                {activeStep === 0 ? (
                    <ul className="flex flex-col gap-2">
                        {remainingWinners.map((currentWinner) => {
                            const winnerName = `${currentWinner.firstName} ${currentWinner.lastName}`;
                            const selectedPackage = packageSelections[currentWinner.id];
                            const selectionError = packageSelectionErrorStates[currentWinner.id];
                            const packagesOfOthers = remainingWinners
                                .filter((otherWinner) => otherWinner.id !== currentWinner.id)
                                .map((otherWinner) => packageSelections[otherWinner.id])
                                .filter((otherPackage) => !!otherPackage);
                            return (
                                <li
                                    key={currentWinner.id}
                                    className={cn(
                                        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl border-[1.5px] bg-raised py-2.5 pr-2.5 pl-4',
                                        selectionError ? 'border-destructive' : 'border-transparent'
                                    )}
                                >
                                    <div>
                                        <div className="text-base font-semibold">{winnerName}</div>
                                        {selectionError && (
                                            <p className="text-[13px] text-destructive" role="alert">
                                                <LocalizedText
                                                    translationKey={
                                                        selectionError === 'failed' ? 'calendar.dialogs.new_winners.table.error_package_selection' : 'calendar.dialogs.new_winners.missing_package'
                                                    }
                                                />
                                            </p>
                                        )}
                                    </div>
                                    <PackagePicker
                                        winnerName={winnerName}
                                        packageCount={props.numberOfMaxSubPackages}
                                        selectedPackage={selectedPackage}
                                        takenPackages={[...props.existingPackages, ...packagesOfOthers]}
                                        disabled={savingWinnerIds.includes(currentWinner.id)}
                                        onSelect={(newPackage) => selectPackageForUser(currentWinner.id, newPackage ?? '')}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    winnersStatus === 'failed' && (
                        <p role="alert" className="text-center text-destructive">
                            <LocalizedText translationKey={'calendar.dialogs.new_winners.error_loading_winners'} />
                        </p>
                    )
                )}
                {activeStep === 0 ? (
                    <div className="flex flex-wrap items-center gap-2.5">
                        {!isRevealed && (
                            <Button variant="outline" onClick={handleDialogCancelClick}>
                                <LocalizedText translationKey={'calendar.dialogs.new_winners.cancel_button'} />
                            </Button>
                        )}
                        {__DEV__ && (
                            <Button variant="outline" onClick={handleFillPackageSelectionAutomatically}>
                                <LocalizedText translationKey={'calendar.dialogs.new_winners.autofill_button'} />
                            </Button>
                        )}
                        <span className="grow" />
                        <Button className="px-7 text-base" disabled={savingWinnerIds.length > 0} onClick={handleDialogNextPage}>
                            <LocalizedText translationKey={'calendar.dialogs.new_winners.accept_button'} />
                        </Button>
                    </div>
                ) : (
                    <div className="flex flex-wrap justify-center gap-2.5">
                        <Button variant="outline" onClick={() => setActiveStep(0)}>
                            <LocalizedText translationKey={'calendar.dialogs.new_winners.back_button'} />
                        </Button>
                        <Button className="px-8 text-base" onClick={handleDialogClose}>
                            <LocalizedText translationKey={'calendar.dialogs.new_winners.finish_button'} />
                        </Button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};
