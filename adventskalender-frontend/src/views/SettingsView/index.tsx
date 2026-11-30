import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LocalizedText } from '../../components/LocalizedText';
import { ChangeEvent, FormEvent, useContext, useRef, useState } from 'react';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { ApiResponseError, apiFetch } from '../../api';
import { PasswordChangedDialog } from '../../dialogs/PasswordChangedDialog';
import { PasswordNotChangedDialog } from '../../dialogs/PasswordNotChangedDialog';
import { PasswordStrengthMeter } from '../../components/PasswordStrengthMeter';
import { VersionDetails } from '../../components/VersionDetails';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type PasswordChangeRejectReason = 'wrong_current_password' | 'passwords_do_not_match' | 'password_too_short' | 'password_too_long' | 'password_too_weak';

const isPasswordChangeRejectReason = (reason: unknown): reason is PasswordChangeRejectReason => {
    return reason === 'wrong_current_password' || reason === 'passwords_do_not_match' || reason === 'password_too_short' || reason === 'password_too_long' || reason === 'password_too_weak';
};

const MINIMUM_PASSWORD_LENGTH = 8;
const MAXIMUM_PASSWORD_BYTES = 72;

const utf8Encoder = new TextEncoder();

const isTooShort = (password: string) => [...password].length < MINIMUM_PASSWORD_LENGTH;

export const SettingsView = () => {
    const localizationContext = useContext(LocalizationContext);
    const [currentPassword, setCurrentPassword] = useState<string>('');
    const [firstPassword, setFirstPassword] = useState<string>('');
    const [secondPassword, setSecondPassword] = useState<string>('');
    const [isPasswordChangedDialogOpen, setIsPasswordChangedDialogOpen] = useState<boolean>(false);
    const [isPasswordChangeFailedDialogOpen, setIsPasswordChangeFailedDialogOpen] = useState<boolean>(false);
    const [isPasswordNotEqualFirst, setIsPasswordNotEqualFirst] = useState<boolean>(false);
    const [isPasswordNotEqualSecond, setIsPasswordNotEqualSecond] = useState<boolean>(false);
    const [passwordStrength, setPasswordStrength] = useState<number | null>(null);
    const latestFirstPassword = useRef<string>('');
    const isFirstPasswordTooLong = utf8Encoder.encode(firstPassword).length > MAXIMUM_PASSWORD_BYTES;
    const hasFirstPasswordError = isPasswordNotEqualFirst || isFirstPasswordTooLong;

    const handleCurrentPasswordChange = (event: ChangeEvent<HTMLInputElement>) => {
        setCurrentPassword(event.target.value);
    };

    const handleChangeOfFirstPassword = (event: ChangeEvent<HTMLInputElement>) => {
        const newPassword = event.target.value;
        latestFirstPassword.current = newPassword;
        setFirstPassword(newPassword);
        if (!newPassword) {
            setPasswordStrength(null);
            setIsPasswordNotEqualFirst(false);
            return;
        }

        // loaded on demand to keep the large zxcvbn dictionary out of the entry bundle
        import('zxcvbn')
            .then(({ default: zxcvbn }) => {
                if (latestFirstPassword.current !== newPassword) {
                    return;
                }
                const result = zxcvbn(newPassword);
                setPasswordStrength(result.score);
                setIsPasswordNotEqualFirst(isTooShort(newPassword) || result.score < 2);
            })
            .catch(() => {
                if (latestFirstPassword.current !== newPassword) {
                    return;
                }
                // without a strength estimation we cannot give the user feedback, the backend still validates it
                setIsPasswordNotEqualFirst(isTooShort(newPassword));
                setPasswordStrength(0);
            });
    };

    const handleChangeOfSecondPassword = (event: ChangeEvent<HTMLInputElement>) => {
        setSecondPassword(event.target.value);
        setIsPasswordNotEqualSecond(isTooShort(event.target.value) || firstPassword !== event.target.value);
    };

    const changePassword = (event: FormEvent<HTMLFormElement>) => {
        // ensure that we do not handle the actual submit event anymore
        event.preventDefault();

        // ensure the passwords are within the length limits, strong enough, and exactly the same
        if (isTooShort(firstPassword) || isFirstPasswordTooLong || (passwordStrength ?? 0) < 2 || firstPassword !== secondPassword) {
            return;
        }

        // combine the password information into a single struct
        const requestData = {
            current_password: currentPassword,
            first_time: firstPassword,
            second_time: secondPassword,
        };

        // request settings a new password
        apiFetch('/auth/password', { method: 'PUT', body: requestData })
            .then(() => {
                setIsPasswordChangedDialogOpen(true);
            })
            .catch((error: unknown) => {
                // the backend rejected the new password with a reason we can show to the user
                if (error instanceof ApiResponseError && error.status === 422) {
                    return error.response
                        .json()
                        .catch(() => undefined)
                        .then((body) => {
                            const reason = isPasswordChangeRejectReason(body?.reason) ? body.reason : undefined;
                            const localizedReason = reason
                                ? localizationContext.translate(`settings.cards.password.errors.${reason}`)
                                : localizationContext.translate('settings.cards.password.errors.unknown');
                            toast.error(localizedReason, {
                                duration: 6000,
                            });
                        });
                }

                if (error instanceof ApiResponseError && error.status === 429) {
                    const retryAfterSeconds = error.response.headers.get('Retry-After') ?? '0';
                    toast.error(localizationContext.translate('settings.cards.password.errors.rate_limited', [retryAfterSeconds]), {
                        duration: 6000,
                    });
                    return;
                }

                // in all other cases, we expect that there was an unknown error. We indicate that to the user by
                // showing a proper error dialog
                setIsPasswordChangeFailedDialogOpen(true);
            });
    };

    return (
        <div className="flex flex-col gap-7">
            <PasswordChangedDialog isOpen={isPasswordChangedDialogOpen} setDialogOpenStateFunction={setIsPasswordChangedDialogOpen} />
            <PasswordNotChangedDialog isOpen={isPasswordChangeFailedDialogOpen} setDialogOpenStateFunction={setIsPasswordChangeFailedDialogOpen} />
            <h1 className="font-display text-[40px] font-bold leading-[1.1]">{localizationContext.translate('settings.title')}</h1>
            <div className="flex flex-wrap items-start gap-6">
                <form onSubmit={changePassword} className="flex min-w-0 flex-[1_1_400px] flex-col gap-[18px] rounded-2xl border bg-card p-6">
                    <h2 className="font-display text-[22px] font-bold">
                        <LocalizedText translationKey={'settings.cards.password.headline'} />
                    </h2>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="current-password-input">{localizationContext.translate('settings.cards.password.labels.password_current')}</Label>
                        <Input id="current-password-input" type="password" autoComplete="current-password" onChange={handleCurrentPasswordChange} required />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="first-password-input">{localizationContext.translate('settings.cards.password.labels.password_first')}</Label>
                        <Input
                            id="first-password-input"
                            type="password"
                            autoComplete="new-password"
                            onChange={handleChangeOfFirstPassword}
                            className={cn(hasFirstPasswordError && 'border-destructive focus-visible:outline-destructive')}
                            aria-invalid={hasFirstPasswordError}
                            aria-describedby={hasFirstPasswordError ? 'first-password-error' : undefined}
                        />
                        <PasswordStrengthMeter score={passwordStrength} />
                        {hasFirstPasswordError && (
                            <p id="first-password-error" className="text-sm text-destructive" role="alert">
                                <LocalizedText translationKey={isFirstPasswordTooLong ? 'settings.cards.password.errors.password_too_long' : 'settings.cards.password.errors.password_too_weak'} />
                            </p>
                        )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="second-password-input">{localizationContext.translate('settings.cards.password.labels.password_repeated')}</Label>
                        <Input
                            id="second-password-input"
                            type="password"
                            autoComplete="new-password"
                            onChange={handleChangeOfSecondPassword}
                            className={cn(isPasswordNotEqualSecond && 'border-destructive focus-visible:outline-destructive')}
                            aria-invalid={isPasswordNotEqualSecond}
                            aria-describedby={isPasswordNotEqualSecond ? 'second-password-error' : undefined}
                        />
                        {isPasswordNotEqualSecond && (
                            <p id="second-password-error" className="text-sm text-destructive" role="alert">
                                <LocalizedText translationKey={'settings.cards.password.errors.passwords_do_not_match'} />
                            </p>
                        )}
                    </div>
                    <Button type="submit" size="lg" disabled={isTooShort(firstPassword) || isFirstPasswordTooLong || (passwordStrength ?? 0) < 2 || firstPassword !== secondPassword}>
                        <LocalizedText translationKey={'settings.cards.password.buttons.change'} />
                    </Button>
                    <p className="text-[13px] text-muted-foreground">
                        <LocalizedText translationKey={'settings.cards.password.hint'} />
                    </p>
                </form>
                <div className="min-w-0 flex-[1_1_400px]">
                    <VersionDetails />
                </div>
            </div>
        </div>
    );
};
