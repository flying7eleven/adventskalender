import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { LocalizedText } from '../../components/LocalizedText';
import { WinnerReveal } from '../../components/WinnerReveal';
import { getRevealDialogClassName } from '../../components/WinnerReveal/dialogClassName';
import { cn } from '@/lib/utils';
import { WinnerInformation } from '../../api.ts';

interface Props {
    winningDate: string;
    listOfWinner: WinnerInformation[];
    isOpen: boolean;
    onClose: () => void;
}

export const ViewWinnersDialog = (props: Props) => {
    return (
        <Dialog open={props.isOpen} onOpenChange={(open) => !open && props.onClose()}>
            <DialogContent aria-describedby={undefined} className={cn('max-h-[90vh] max-w-[720px] overflow-y-auto border-[1.5px] border-primary', getRevealDialogClassName(props.winningDate))}>
                <WinnerReveal date={props.winningDate} winners={props.listOfWinner} />
                <div className="flex justify-center">
                    <Button className="px-8 text-base" onClick={props.onClose}>
                        <LocalizedText translationKey={'calendar.dialogs.new_winners.finish_button'} />
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};
