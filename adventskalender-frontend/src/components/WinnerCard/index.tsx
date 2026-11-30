import { WinnerInformation } from '../../api';
import { useContext, useMemo, useState } from 'react';
import { format, parse } from 'date-fns';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { Eye, Pencil } from 'lucide-react';
import { WinnerChip } from '../WinnerChip';
import { EditWinnerDialog } from '../../dialogs/EditWinnerDialog';
import { ViewWinnersDialog } from '../../dialogs/ViewWinnersDialog';
import { Button } from '@/components/ui/button';
import { sortByPackage } from '../../utils/sortByPackage';

interface Props {
    winningDate: string;
    listOfWinner: WinnerInformation[];
    updateWinnerList?: () => void;
    numberOfMaxSubPackages: number;
}

export const WinnerCard = (props: Props) => {
    const localizationContext = useContext(LocalizationContext);
    const [editDialogOpen, setEditDialogOpen] = useState<boolean>(false);
    const [viewDialogOpen, setViewDialogOpen] = useState<boolean>(false);
    const packageSelections = useMemo(() => {
        const selections: { [key: string]: string } = {};
        props.listOfWinner.forEach((winner) => {
            selections[winner.id] = winner.presentIdentifier ? winner.presentIdentifier : '';
        });
        return selections;
    }, [props.listOfWinner]);
    const winningDate = parse(props.winningDate, 'yyyy-MM-dd', new Date());

    return (
        <article className="flex flex-wrap items-center gap-x-5 gap-y-3.5 rounded-2xl border bg-card p-4">
            <EditWinnerDialog
                listOfWinner={props.listOfWinner}
                isOpen={editDialogOpen}
                setDialogOpenStateFunction={setEditDialogOpen}
                numberOfMaxSubPackages={props.numberOfMaxSubPackages}
                packageSelections={packageSelections}
                updateWinnerList={props.updateWinnerList}
            />
            <ViewWinnersDialog winningDate={props.winningDate} listOfWinner={props.listOfWinner} isOpen={viewDialogOpen} onClose={() => setViewDialogOpen(false)} />
            <div className="flex flex-[0_0_250px] items-center gap-3.5">
                <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-gold-line bg-raised font-display text-[28px] font-bold text-gold-ink">
                    {winningDate.getDate()}
                </div>
                <div>
                    <h2 className="whitespace-nowrap text-base font-semibold">{`${localizationContext.translate('winners.cards.winners.headline')} ${format(winningDate, 'dd.MM.yyyy')}`}</h2>
                    <p className="text-[13px] text-muted-foreground">{format(winningDate, 'EEEE', { locale: localizationContext.dateLocale })}</p>
                </div>
            </div>
            <ul className="flex min-w-0 flex-[1_1_420px] flex-wrap gap-1.5">
                {sortByPackage(props.listOfWinner, (winner) => winner.presentIdentifier).map((winner) => (
                    <WinnerChip key={winner.id} winner={winner} updateWinnerList={props.updateWinnerList} />
                ))}
            </ul>
            <div className="flex gap-1.5">
                <Button variant="outline" size="icon" onClick={() => setViewDialogOpen(true)} aria-label={localizationContext.translate('winners.cards.winners.button_view')}>
                    <Eye aria-hidden="true" />
                </Button>
                {__DEV__ && (
                    <Button variant="outline" size="icon" onClick={() => setEditDialogOpen(true)} aria-label={localizationContext.translate('winners.cards.winners.button_edit')}>
                        <Pencil aria-hidden="true" />
                    </Button>
                )}
            </div>
        </article>
    );
};
