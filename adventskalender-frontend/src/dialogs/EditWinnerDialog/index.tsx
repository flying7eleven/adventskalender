import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { LocalizedText } from '../../components/LocalizedText';
import { PackagePicker } from '../../components/PackagePicker';
import { ApiAuthExpiredError, apiFetch, WinnerInformation } from '../../api.ts';
import { Dispatch, SetStateAction, useState } from 'react';
import { useAuthentication } from '../../hooks/useAuthentication';
import { useNavigate } from 'react-router';
import { cn } from '@/lib/utils';

interface Props {
    listOfWinner: WinnerInformation[];
    isOpen: boolean;
    numberOfMaxSubPackages: number;
    setDialogOpenStateFunction: Dispatch<SetStateAction<boolean>>;
    packageSelections: Record<string, string>;
    updateWinnerList?: () => void;
}

export const EditWinnerDialog = (props: Props) => {
    const [packageSelectionErrorStates, setPackageSelectionErrorStates] = useState<{ [key: string]: boolean }>({});
    const [savingWinnerIds, setSavingWinnerIds] = useState<number[]>([]);
    const auth = useAuthentication();
    const navigate = useNavigate();
    const [packageSelections, setPackageSelections] = useState<Record<string, string>>(props.packageSelections);
    const [syncedPackageSelections, setSyncedPackageSelections] = useState<Record<string, string>>(props.packageSelections);
    if (syncedPackageSelections !== props.packageSelections) {
        setSyncedPackageSelections(props.packageSelections);
        setPackageSelections(props.packageSelections);
    }

    const selectPackageForUser = (userId: number, packageValue: string) => {
        // if we are not authenticated, skip fetching the infos
        if (!auth.isAuthenticated) {
            return;
        }

        // the picker of the winner stays blocked until the backend answered, so two quick selections cannot be stored in a different order than shown
        setSavingWinnerIds((previousIds) => [...previousIds, userId]);
        apiFetch(`/participants/${userId}`, { method: 'PUT', body: { package: packageValue } })
            .then(() => {
                setPackageSelections((previousSelections) => ({ ...previousSelections, [userId]: packageValue }));
                setPackageSelectionErrorStates((previousErrorStates) => ({ ...previousErrorStates, [userId]: false }));

                if (props.updateWinnerList) {
                    props.updateWinnerList();
                }
            })
            .catch((error: unknown) => {
                if (error instanceof ApiAuthExpiredError) {
                    logoutUser();
                }
                setPackageSelectionErrorStates((previousErrorStates) => ({ ...previousErrorStates, [userId]: true }));
            })
            .finally(() => setSavingWinnerIds((previousIds) => previousIds.filter((id) => id !== userId)));
    };

    const logoutUser = () => {
        auth.signout(() => navigate('/'));
    };

    return (
        <Dialog open={props.isOpen} onOpenChange={(open) => !open && props.setDialogOpenStateFunction(false)}>
            <DialogContent aria-describedby={undefined} className="max-w-[720px]">
                <DialogHeader>
                    <DialogTitle>
                        <LocalizedText translationKey={'winners.dialogs.edit_participant.title'} />
                    </DialogTitle>
                </DialogHeader>
                <ul className="flex flex-col gap-2">
                    {props.listOfWinner.map((currentWinner) => {
                        const winnerName = `${currentWinner.firstName} ${currentWinner.lastName}`;
                        const packagesOfOthers = props.listOfWinner
                            .filter((otherWinner) => otherWinner.id !== currentWinner.id)
                            .map((otherWinner) => packageSelections[otherWinner.id])
                            .filter((otherPackage) => !!otherPackage);
                        return (
                            <li
                                key={currentWinner.id}
                                className={cn(
                                    'flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl border-[1.5px] bg-raised py-2.5 pr-2.5 pl-4',
                                    packageSelectionErrorStates[currentWinner.id] ? 'border-destructive' : 'border-transparent'
                                )}
                            >
                                <div>
                                    <div className="text-base font-semibold">{winnerName}</div>
                                    {packageSelectionErrorStates[currentWinner.id] && (
                                        <p className="text-[13px] text-destructive" role="alert">
                                            <LocalizedText translationKey={'winners.dialogs.edit_participant.table.error_package_selection'} />
                                        </p>
                                    )}
                                </div>
                                <PackagePicker
                                    winnerName={winnerName}
                                    packageCount={props.numberOfMaxSubPackages}
                                    selectedPackage={packageSelections[currentWinner.id]}
                                    takenPackages={packagesOfOthers}
                                    disabled={savingWinnerIds.includes(currentWinner.id)}
                                    onSelect={(newPackage) => selectPackageForUser(currentWinner.id, newPackage ?? '')}
                                />
                            </li>
                        );
                    })}
                </ul>
                <DialogFooter>
                    <Button onClick={() => props.setDialogOpenStateFunction(false)}>
                        <LocalizedText translationKey={'winners.dialogs.edit_participant.close_button'} />
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
