import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useContext } from 'react';
import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { BrandStar } from '../BrandStar';

interface AppHeaderProps {
    onLogout: () => void;
    isAdmin: boolean;
}

const navigationLinkClassName = ({ isActive }: { isActive: boolean }) =>
    cn(
        'rounded-lg px-3.5 py-3 no-underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        isActive ? 'bg-raised font-semibold text-foreground' : 'font-medium text-muted-foreground hover:text-foreground'
    );

export const AppHeader = ({ onLogout, isAdmin }: AppHeaderProps) => {
    const localizationContext = useContext(LocalizationContext);

    return (
        <header className="border-b border-border-subtle">
            <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-8 gap-y-3 px-6 py-3.5">
                <div className="flex items-center gap-2.5 font-display text-xl font-bold">
                    <BrandStar />
                    {localizationContext.translate('global.header.app_title')}
                </div>
                <nav className="flex grow flex-wrap gap-1">
                    <NavLink to="/" end className={navigationLinkClassName}>
                        {localizationContext.translate('global.navigation.calendar')}
                    </NavLink>
                    <NavLink to="/winners" className={navigationLinkClassName}>
                        {localizationContext.translate('global.navigation.winners')}
                    </NavLink>
                    <NavLink to="/settings" className={navigationLinkClassName}>
                        {localizationContext.translate('global.navigation.settings')}
                    </NavLink>
                    {isAdmin && (
                        <>
                            <NavLink to="/admin/limits" className={navigationLinkClassName}>
                                {localizationContext.translate('global.navigation.winner_limits')}
                            </NavLink>
                            <NavLink to="/admin/users" className={navigationLinkClassName}>
                                {localizationContext.translate('global.navigation.users')}
                            </NavLink>
                        </>
                    )}
                </nav>
                <div className="flex items-center gap-2">
                    <ThemeToggle />
                    <Button variant="outline" onClick={onLogout} className="min-h-11 px-4">
                        {localizationContext.translate('global.header.logout_button')}
                    </Button>
                </div>
            </div>
        </header>
    );
};
