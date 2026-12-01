import { useContext } from 'react';
import { toast } from 'sonner';
import { ApiAuthExpiredError, ApiResponseError, apiFetch, type ApiRequestInit } from '../../api';
import { WinnerLimitEditor } from '../../components/WinnerLimitEditor';
import { useAuthentication } from '../../hooks/useAuthentication';
import { useWinnerLimits } from '../../hooks/useWinnerLimits';
import { useWinnersByDate } from '../../hooks/useWinnersByDate';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { WinnerLimitsSchema } from '../../schemas';

export const WinnerLimitsView = () => {
    const localizationContext = useContext(LocalizationContext);
    const auth = useAuthentication();
    const { limits, hasLoadError, replace } = useWinnerLimits();
    const { winners } = useWinnersByDate();

    const changeLimits = (path: string, init: ApiRequestInit) =>
        apiFetch(path, WinnerLimitsSchema, init)
            .then((changedLimits) => {
                replace(changedLimits);
                toast.success(localizationContext.translate('admin.limits.saved'));
            })
            .catch((error: unknown) => {
                // a refused change drops the admin pages if the role is gone, and is reported as failed otherwise
                if (error instanceof ApiAuthExpiredError) {
                    auth.recheckRole();
                }
                const messageKey = error instanceof ApiResponseError && error.status === 409 ? 'admin.limits.conflict' : 'admin.limits.failed';
                toast.error(localizationContext.translate(messageKey), { duration: 6000 });
            });

    if (limits === null) {
        return hasLoadError ? (
            <p role="alert" className="text-destructive">
                {localizationContext.translate('admin.limits.load_error')}
            </p>
        ) : (
            <p role="status" className="text-muted-foreground">
                {localizationContext.translate('admin.limits.loading')}
            </p>
        );
    }

    return (
        <div className="flex flex-col gap-7">
            <div className="flex flex-col gap-2">
                <h1 className="font-display text-[40px] font-bold leading-[1.1]">{localizationContext.translate('admin.limits.title')}</h1>
                <p className="max-w-[640px] text-muted-foreground">{localizationContext.translate('admin.limits.lead')}</p>
            </div>
            <section className="rounded-2xl border bg-card px-6 py-3">
                <WinnerLimitEditor
                    key={limits.default_max_winners}
                    label={localizationContext.translate('admin.limits.default_label')}
                    limit={limits.default_max_winners}
                    onSave={(limit) => changeLimits('/winner-limits/default', { method: 'PUT', body: { max_winners: limit } })}
                />
            </section>
            <section className="rounded-2xl border bg-card px-6 py-3">
                {limits.days.map(({ day, max_winners, is_override }) => (
                    <WinnerLimitEditor
                        key={`${day}-${max_winners}-${is_override}`}
                        label={localizationContext.translate('admin.limits.day_label', [Number(day.slice(8))])}
                        limit={max_winners}
                        isOverride={is_override}
                        drawn={winners?.[day]?.length ?? 0}
                        onSave={(limit) => changeLimits(`/winner-limits/days/${day}`, { method: 'PUT', body: { max_winners: limit } })}
                        onReset={() => changeLimits(`/winner-limits/days/${day}`, { method: 'DELETE' })}
                    />
                ))}
            </section>
        </div>
    );
};
