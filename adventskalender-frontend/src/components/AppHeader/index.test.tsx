import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { AppHeader } from './index';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';

const renderHeader = (path = '/', isAdmin = false) => {
    const onLogout = vi.fn();
    render(
        <MemoryRouter initialEntries={[path]}>
            <LocalizationProvider resources={{ english: English, german: German }}>
                <AppHeader onLogout={onLogout} isAdmin={isAdmin} />
            </LocalizationProvider>
        </MemoryRouter>
    );
    return { onLogout };
};

describe('AppHeader', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('shows the app name', () => {
        renderHeader();

        expect(screen.getByText(English.global.header.app_title)).toBeInTheDocument();
    });

    test('links the calendar, the past winners and the settings', () => {
        renderHeader();
        const navigation = screen.getByRole('navigation');

        expect(within(navigation).getByRole('link', { name: English.global.navigation.calendar })).toHaveAttribute('href', '/');
        expect(within(navigation).getByRole('link', { name: English.global.navigation.winners })).toHaveAttribute('href', '/winners');
        expect(within(navigation).getByRole('link', { name: English.global.navigation.settings })).toHaveAttribute('href', '/settings');
    });

    test('links the admin pages only for admins', () => {
        renderHeader('/', true);
        const navigation = screen.getByRole('navigation');

        expect(within(navigation).getByRole('link', { name: English.global.navigation.winner_limits })).toHaveAttribute('href', '/admin/limits');
        expect(within(navigation).getByRole('link', { name: English.global.navigation.users })).toHaveAttribute('href', '/admin/users');
    });

    test('shows drawers no admin links', () => {
        renderHeader();

        expect(screen.queryByRole('link', { name: English.global.navigation.winner_limits })).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: English.global.navigation.users })).not.toBeInTheDocument();
    });

    test('marks only the link of the current page as current', () => {
        renderHeader('/winners');

        expect(screen.getByRole('link', { name: English.global.navigation.winners })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: English.global.navigation.calendar })).not.toHaveAttribute('aria-current');
        expect(screen.getByRole('link', { name: English.global.navigation.settings })).not.toHaveAttribute('aria-current');
    });

    test('names the links in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderHeader();

        expect(screen.getByRole('link', { name: German.global.navigation.calendar })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: German.global.navigation.winners })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: German.global.header.logout_button })).toBeInTheDocument();
    });

    test('logs out with the logout button', async () => {
        const { onLogout } = renderHeader();

        await userEvent.setup().click(screen.getByRole('button', { name: English.global.header.logout_button }));

        expect(onLogout).toHaveBeenCalledTimes(1);
    });
});
