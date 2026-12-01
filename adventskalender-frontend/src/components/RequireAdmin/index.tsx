import { ReactNode, useContext } from 'react';
import { useAuthentication } from '../../hooks/useAuthentication';
import { LocalizationContext } from '../../provider/LocalizationContext';

export const RequireAdmin = ({ children }: { children: ReactNode }) => {
    const auth = useAuthentication();
    const localizationContext = useContext(LocalizationContext);

    if (auth.isLoading) {
        return null;
    }

    if (!auth.isAdmin) {
        return (
            <p role="alert" className="text-muted-foreground">
                {localizationContext.translate('global.not_allowed.message')}
            </p>
        );
    }

    return children;
};
