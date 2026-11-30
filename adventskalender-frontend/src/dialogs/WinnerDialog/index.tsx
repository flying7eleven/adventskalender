import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { LocalizedText } from '../../components/LocalizedText';
import { PackagePicker } from '../../components/PackagePicker';
import { SpecialTextItem, WinnerSummary } from '../../components/WinnerSummary';
import { useContext, useState } from 'react';
import { useAuthentication } from '../../hooks/useAuthentication';
import { useNavigate } from 'react-router';
import { ApiAuthExpiredError, ApiResponseError, apiFetch, MAX_WINNERS_PER_DAY, WinnerInformation } from '../../api.ts';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { Participant, ParticipantSchema } from '../../schemas';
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
    const [fetchError, setFetchError] = useState<boolean>(false);
    const [packageSelectionErrorStates, setPackageSelectionErrorStates] = useState<Record<string, PackageSelectionError | false>>({});
    const [unpickedWinnerIds, setUnpickedWinnerIds] = useState<number[]>([]);
    const remainingWinners = props.winner.filter((currentWinner) => !unpickedWinnerIds.includes(currentWinner.id));
    const USABLE_PACKAGE_ALPHABET = Array.from(Array(MAX_WINNERS_PER_DAY))
        .map((_, i) => i + 65)
        .map((x) => String.fromCharCode(x));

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
        setPackageSelections({});
        setPackageSelectionErrorStates({});
        setUnpickedWinnerIds([]);
        props.setDialogOpenStateFunction(false);
    };

    const handleDialogNextPage = () => {
        if (!allSubPackagesAreSelected()) {
            markPackagesNotSelectedAsError();
            return;
        }
        prepareWinnerData(remainingWinners.length < MAX_WINNERS_PER_DAY);
        setActiveStep(activeStep + 1);
    };

    const handleDialogCancelClick = () => {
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

        // since we have a token, we can update the package selection for the given user id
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
            });
    };

    const prepareWinnerData = (refetchWinners: boolean) => {
        if (refetchWinners) {
            // Fetch winners from backend to get all winners for the day
            apiFetch(`/participants/won/${props.date}`, z.array(ParticipantSchema))
                .then((winners) => {
                    setFetchedWinners(winners);
                    setFetchError(false);
                })
                .catch((error: unknown) => {
                    // if it seems that we are not authorized, invalidate the token. By invalidating the token,
                    // the user should automatically be redirected to the login page
                    if (error instanceof ApiAuthExpiredError) {
                        logoutUser();
                    }
                    setFetchError(true);
                });
        } else {
            // Clear fetched winners when not refetching
            setFetchedWinners([]);
            setFetchError(false);
        }
    };

    const renderWinnerText = () => {
        if (fetchError) {
            return (
                <span className="text-destructive">
                    <LocalizedText translationKey={'calendar.dialogs.new_winners.error_loading_winners'} />
                </span>
            );
        }

        const summarizedWinners: WinnerInformation[] =
            fetchedWinners.length > 0
                ? fetchedWinners.map((winner) => ({ id: winner.id, firstName: winner.first_name, lastName: winner.last_name, presentIdentifier: winner.present_identifier }))
                : remainingWinners.map((winner) => ({ ...winner, presentIdentifier: packageSelections[winner.id] }));

        return <WinnerSummary date={props.date} winners={summarizedWinners} />;
    };

    return (
        <Dialog open={props.isOpen} onOpenChange={(open) => !open && (activeStep === 0 ? handleDialogCancelClick() : handleDialogClose())}>
            <DialogContent
                className="max-w-3xl max-h-[80vh] overflow-y-auto"
                onEscapeKeyDown={(event) => event.preventDefault()}
                onPointerDownOutside={(event) => event.preventDefault()}
                onInteractOutside={(event) => event.preventDefault()}
            >
                <DialogHeader>
                    <DialogTitle>{activeStep === 0 ? <LocalizedText translationKey={'calendar.dialogs.new_winners.title'} /> : <SpecialTextItem date={props.date} />}</DialogTitle>
                    {activeStep === 0 && (
                        <DialogDescription>
                            <LocalizedText translationKey={'calendar.dialogs.new_winners.text'} />
                        </DialogDescription>
                    )}
                </DialogHeader>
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
                                        onSelect={(newPackage) => selectPackageForUser(currentWinner.id, newPackage ?? '')}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <div className="text-sm text-foreground">{renderWinnerText()}</div>
                )}
                <DialogFooter className="flex-col sm:flex-row gap-2">
                    {__DEV__ && (
                        <Button variant="secondary" onClick={handleFillPackageSelectionAutomatically} className="sm:mr-auto">
                            <LocalizedText translationKey={'calendar.dialogs.new_winners.autofill_button'} />
                        </Button>
                    )}
                    {activeStep === 0 && (
                        <Button variant="destructive" onClick={handleDialogCancelClick}>
                            <LocalizedText translationKey={'calendar.dialogs.new_winners.cancel_button'} />
                        </Button>
                    )}
                    <Button onClick={activeStep === 0 ? handleDialogNextPage : handleDialogClose}>
                        <LocalizedText translationKey={activeStep === 0 ? 'calendar.dialogs.new_winners.accept_button' : 'calendar.dialogs.new_winners.finish_button'} />
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
