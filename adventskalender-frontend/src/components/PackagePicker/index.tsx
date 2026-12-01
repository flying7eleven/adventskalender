import { useContext } from 'react';
import { cn } from '@/lib/utils';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { getPackageLetters } from '../../utils/packages';

interface Props {
    winnerName: string;
    packageCount: number;
    selectedPackage: string | null | undefined;
    takenPackages: string[];
    disabled?: boolean;
    onSelect: (selectedPackage: string | null) => void;
}

export const PackagePicker = ({ winnerName, packageCount, selectedPackage, takenPackages, disabled = false, onSelect }: Props) => {
    const localizationContext = useContext(LocalizationContext);
    const packages = getPackageLetters(packageCount);

    return (
        <div role="group" aria-label={localizationContext.translate('global.package_picker.group_label', [winnerName])} className="flex flex-wrap gap-1.5">
            {packages.map((letter) => {
                const isSelected = letter === selectedPackage;
                const isTaken = !isSelected && takenPackages.includes(letter);
                return (
                    <button
                        key={letter}
                        type="button"
                        disabled={isTaken}
                        // a saving picker stays focusable, so the keyboard focus does not jump out of the dialog
                        aria-disabled={disabled || undefined}
                        aria-pressed={isSelected}
                        aria-label={
                            localizationContext.translate('global.package_picker.package_label', [letter]) + (isTaken ? localizationContext.translate('global.package_picker.taken_suffix') : '')
                        }
                        onClick={() => !disabled && onSelect(isSelected ? null : letter)}
                        className={cn(
                            'size-11 cursor-pointer rounded-[10px] border-[1.5px] font-display text-lg font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed aria-disabled:cursor-wait',
                            isSelected ? 'border-primary bg-primary text-primary-foreground' : isTaken ? 'border-border-subtle text-disabled' : 'border-input text-foreground hover:bg-raised',
                            disabled && 'opacity-60'
                        )}
                    >
                        {letter}
                    </button>
                );
            })}
        </div>
    );
};
