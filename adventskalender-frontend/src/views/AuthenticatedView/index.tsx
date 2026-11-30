import { useState, useContext, ReactElement, useEffect, useRef } from 'react';
import { useAuthentication } from '../../hooks/useAuthentication';
import { useNavigate } from 'react-router';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { sessionManager } from '../../utils/SessionManager';
import { SessionExpiryWarningDialog } from '../../dialogs/SessionExpiryWarningDialog';
import { AppHeader } from '../../components/AppHeader';
import { apiFetch } from '../../api';
import { SessionInformationSchema } from '../../schemas';
import { toast } from 'sonner';

interface Props {
    content: ReactElement;
}

export const AuthenticatedView = (props: Props) => {
    const [showExpiryWarning, setShowExpiryWarning] = useState<boolean>(false);
    const auth = useAuthentication();
    const navigate = useNavigate();
    const localizationContext = useContext(LocalizationContext);

    const sessionExpiredRef = useRef(false);

    const logoutUser = () => {
        sessionManager.stopMonitoring();
        auth.signout(() => navigate('/'));
    };

    const handleSessionExpired = () => {
        if (sessionExpiredRef.current) {
            return;
        }
        sessionExpiredRef.current = true;
        toast.error(localizationContext.translate('session.expired.message'), { duration: 10000 });
        sessionManager.stopMonitoring();
        auth.signoutLocally(() => navigate('/login'));
    };

    const recheckSession = () => {
        // The local expiry timer fired, but another browser tab may have
        // refreshed the cookie in the meantime. Ask the backend for the
        // session's remaining lifetime: if it is still valid, reschedule the
        // monitoring; otherwise the session really has expired.
        apiFetch('/auth/me', SessionInformationSchema)
            .then((sessionInformation) => {
                sessionManager.startMonitoring(sessionInformation.expires_in, () => setShowExpiryWarning(true), handleSessionExpired);
            })
            .catch(() => {
                handleSessionExpired();
            });
    };

    const handleExtendSession = () => {
        // Close the warning dialog
        setShowExpiryWarning(false);

        // Ask the backend to re-issue the auth cookie; on success reschedule the
        // warning and expiry against the new expiry reported by the backend
        auth.refresh(
            (expiresIn) => sessionManager.startMonitoring(expiresIn, () => setShowExpiryWarning(true), recheckSession),
            () => handleSessionExpired()
        );
    };

    // Start session monitoring when component mounts (user is authenticated)
    useEffect(() => {
        if (auth.isAuthenticated && auth.expiresIn) {
            sessionManager.startMonitoring(auth.expiresIn, () => setShowExpiryWarning(true), recheckSession);
        }

        // Cleanup: stop monitoring when component unmounts
        return () => {
            sessionManager.stopMonitoring();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auth.isAuthenticated, auth.expiresIn]);

    return (
        <>
            <SessionExpiryWarningDialog isOpen={showExpiryWarning} onExtendSession={handleExtendSession} onLogout={logoutUser} />
            <AppHeader onLogout={logoutUser} />
            <main className="mx-auto max-w-[1200px] px-6 pt-9 pb-14">{props.content}</main>
        </>
    );
};
