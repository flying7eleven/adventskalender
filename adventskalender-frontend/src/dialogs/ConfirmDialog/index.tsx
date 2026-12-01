import { ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface Props {
    isOpen: boolean;
    title: string;
    text: string;
    confirmLabel: string;
    cancelLabel: string;
    isConfirmDisabled?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    children?: ReactNode;
}

export const ConfirmDialog = ({ isOpen, title, text, confirmLabel, cancelLabel, isConfirmDisabled = false, onConfirm, onCancel, children }: Props) => (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onCancel()}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{text}</DialogDescription>
            </DialogHeader>
            {children}
            <DialogFooter className="gap-2">
                <Button variant="outline" onClick={onCancel}>
                    {cancelLabel}
                </Button>
                <Button disabled={isConfirmDisabled} onClick={onConfirm}>
                    {confirmLabel}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
);
