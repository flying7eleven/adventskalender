import { useContext, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WinnerInformation } from '../../api';
import { DeleteWinnerDialog } from '../../dialogs/DeleteWinnerDialog';
import { LocalizationContext } from '../../provider/LocalizationContext';

interface Props {
    winner: WinnerInformation;
    updateWinnerList?: () => void;
}

export const WinnerChip = ({ winner, updateWinnerList }: Props) => {
    const localizationContext = useContext(LocalizationContext);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState<boolean>(false);
    const winnerName = `${winner.firstName} ${winner.lastName}`;

    return (
        <li className="flex items-center gap-2 rounded-lg bg-raised py-1 pr-1 pl-1">
            <DeleteWinnerDialog isOpen={deleteDialogOpen} userToDelete={winner} setDialogOpenStateFunction={setDeleteDialogOpen} updateWinnerList={updateWinnerList} />
            <span
                className={cn(
                    'flex size-7 items-center justify-center rounded-md font-display text-[15px] font-bold',
                    winner.presentIdentifier ? 'bg-primary text-primary-foreground' : 'border border-destructive text-destructive'
                )}
            >
                {winner.presentIdentifier || (
                    <>
                        <span aria-hidden="true">–</span>
                        <span className="sr-only">{localizationContext.translate('winners.cards.winners.no_package')}</span>
                    </>
                )}
            </span>
            <span>{winnerName}</span>
            <button
                type="button"
                aria-label={localizationContext.translate('winners.cards.winners.button_remove', [winnerName])}
                onClick={() => setDeleteDialogOpen(true)}
                className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
                <X aria-hidden="true" className="size-4" />
            </button>
        </li>
    );
};
