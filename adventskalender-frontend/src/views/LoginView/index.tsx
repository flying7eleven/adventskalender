import { FormEvent, useContext, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Navigate, useLocation, useNavigate, type Location, type To } from 'react-router';
import { useAuthentication } from '../../hooks/useAuthentication';
import { CircleAlert } from 'lucide-react';
import { LocalizedText } from '../../components/LocalizedText';
import { LoginDoorPanel } from '../../components/LoginDoorPanel';
import { BrandStar } from '../../components/BrandStar';
import { LocalizationContext } from '../../provider/LocalizationContext';

export const LoginView = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const auth = useAuthentication();
    const localizationContext = useContext(LocalizationContext);

    const state = location.state as { from?: Location } | null;
    const from: To = state?.from ? { pathname: state.from.pathname, search: state.from.search, hash: state.from.hash } : '/';

    const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
    const signinPending = useRef<boolean>(false);
    const [alertMessage, setAlertMessage] = useState<string | null>(() => (auth.hasSessionExpired ? localizationContext.translate('session.expired.message') : null));
    const [retrySeconds, setRetrySeconds] = useState<number>(0);
    const isRateLimited = retrySeconds > 0;

    useEffect(() => {
        if (retrySeconds <= 0) {
            return;
        }
        const tick = setTimeout(() => {
            setRetrySeconds(retrySeconds - 1);
            if (retrySeconds === 1) {
                setAlertMessage(null);
            }
        }, 1000);
        return () => clearTimeout(tick);
    }, [retrySeconds]);

    const usernameField = useRef<HTMLInputElement>(null);
    const passwordField = useRef<HTMLInputElement>(null);

    const finishSignin = () => {
        signinPending.current = false;
        setIsSigningIn(false);
    };

    const requestAuthorizationToken = (event: FormEvent) => {
        // ensure that we do not handle the actual submit event anymore
        event.preventDefault();

        // the ref blocks a second submit before the disabled button is rendered
        if (signinPending.current || isRateLimited) {
            return;
        }
        signinPending.current = true;
        setIsSigningIn(true);
        setAlertMessage(null);

        // try to authenticate against the API backend
        auth.signin(usernameField?.current?.value || '', passwordField?.current?.value || '', {
            onSuccess: () => {
                finishSignin();
                // Send them back to the page they tried to visit when they were
                // redirected to the login page. Use { replace: true } so we don't create
                // another entry in the history stack for the login page.  This means that
                // when they get to the protected page and click the back button, they
                // won't end up back on the login page, which is also really nice for the
                // user experience.
                navigate(from, { replace: true });
            },
            onInvalidCredentials: () => {
                finishSignin();
                setAlertMessage(localizationContext.translate('login.alerts.failed_login.message'));
            },
            onRateLimited: (waitTimeSeconds: number) => {
                finishSignin();
                // the Retry-After seconds of the backend count down in the alert and block signing in until they ran out
                if (waitTimeSeconds > 0) {
                    setAlertMessage(localizationContext.translate('login.alerts.rate_limited.message', [waitTimeSeconds]));
                    setRetrySeconds(waitTimeSeconds);
                } else {
                    setAlertMessage(localizationContext.translate('login.alerts.rate_limited.message_without_time'));
                }
            },
            onError: () => {
                finishSignin();
                setAlertMessage(localizationContext.translate('login.alerts.unexpected_error.message'));
            },
        });
    };

    if (auth.isAuthenticated) {
        return <Navigate to={from} replace />;
    }

    return (
        <div className="flex min-h-screen flex-wrap">
            <LoginDoorPanel />
            <main className="flex min-w-0 flex-[1_1_420px] items-center justify-center px-6 py-12">
                <form noValidate onSubmit={requestAuthorizationToken} className="flex w-full max-w-[380px] flex-col gap-5">
                    <div className="flex items-center gap-2.5 font-display text-xl font-bold">
                        <BrandStar />
                        {localizationContext.translate('global.header.app_title')}
                    </div>
                    <h1 className="mt-3 font-display text-[44px] font-bold leading-[1.05]">
                        <LocalizedText translationKey={'login.headlines.signin'} />
                    </h1>
                    {alertMessage && (
                        <div role="alert" className="flex gap-2.5 rounded-[10px] border border-alert-border bg-alert px-3.5 py-3 text-sm text-alert-foreground">
                            <CircleAlert aria-hidden="true" className="mt-px size-[18px] shrink-0" />
                            {isRateLimited ? (
                                <>
                                    {/* screen readers hear the alert once with the initial wait time instead of on every tick */}
                                    <span className="sr-only">{alertMessage}</span>
                                    <span aria-hidden="true">{localizationContext.translate('login.alerts.rate_limited.message', [retrySeconds])}</span>
                                </>
                            ) : (
                                <span>{alertMessage}</span>
                            )}
                        </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="username">
                            <LocalizedText translationKey={'login.form.username_field_label'} />
                        </Label>
                        <Input id="username" name="username" type="text" required maxLength={64} autoComplete="username" autoFocus ref={usernameField} className="bg-card" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="password">
                            <LocalizedText translationKey={'login.form.password_field_label'} />
                        </Label>
                        <Input id="password" name="password" type="password" required autoComplete="current-password" ref={passwordField} className="bg-card" />
                    </div>
                    <Button type="submit" size="lg" className="mt-1" disabled={isSigningIn || isRateLimited}>
                        <LocalizedText translationKey={'login.form.sign_in_button'} />
                    </Button>
                </form>
            </main>
        </div>
    );
};
