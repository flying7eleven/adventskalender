import { useContext, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { HIGHEST_WINNER_LIMIT } from '../../api';
import { LocalizationContext } from '../../provider/LocalizationContext';

interface Props {
    label: string;
    limit: number;
    // a door has its own number or uses the default; the default itself has neither
    isOverride?: boolean;
    drawn?: number;
    onSave: (limit: number) => Promise<void>;
    onReset?: () => Promise<void>;
}

const parseLimit = (value: string) => (/^\d+$/.test(value) && Number(value) <= HIGHEST_WINNER_LIMIT ? Number(value) : null);

// the editor keeps the typed value until the parent hands it a new limit; the parent remounts it with a key per limit
export const WinnerLimitEditor = ({ label, limit, isOverride, drawn, onSave, onReset }: Props) => {
    const localizationContext = useContext(LocalizationContext);
    const [value, setValue] = useState<string>(String(limit));
    const [isSaving, setIsSaving] = useState<boolean>(false);
    const errorId = useId();
    const parsedLimit = parseLimit(value);

    const run = (change: () => Promise<void>) => {
        setIsSaving(true);
        change().finally(() => setIsSaving(false));
    };

    return (
        <div role="group" aria-label={label} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border-subtle py-3 last:border-b-0">
            <span className="min-w-28 font-semibold">{label}</span>
            <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={HIGHEST_WINNER_LIMIT}
                step={1}
                aria-label={label}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className={cn('w-24', parsedLimit === null && 'border-destructive focus-visible:outline-destructive')}
                aria-invalid={parsedLimit === null}
                aria-describedby={parsedLimit === null ? errorId : undefined}
            />
            {isOverride !== undefined && (
                <span className={cn('text-sm font-medium', isOverride ? 'text-gold-ink' : 'text-muted-foreground')}>
                    {localizationContext.translate(isOverride ? 'admin.limits.own_number' : 'admin.limits.uses_default')}
                </span>
            )}
            {drawn !== undefined && <span className="text-sm text-muted-foreground">{localizationContext.translate('admin.limits.drawn', [drawn])}</span>}
            <div className="ml-auto flex gap-2">
                {isOverride && onReset && (
                    <Button variant="outline" disabled={isSaving} onClick={() => run(onReset)}>
                        {localizationContext.translate('admin.limits.reset')}
                    </Button>
                )}
                <Button disabled={isSaving || parsedLimit === null || parsedLimit === limit} onClick={() => parsedLimit !== null && run(() => onSave(parsedLimit))}>
                    {localizationContext.translate('admin.limits.save')}
                </Button>
            </div>
            {parsedLimit === null && (
                <p id={errorId} role="alert" className="basis-full text-sm text-destructive">
                    {localizationContext.translate('admin.limits.invalid')}
                </p>
            )}
        </div>
    );
};
