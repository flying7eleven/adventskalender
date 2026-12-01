import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { RequireAdmin } from './index';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';

const renderAsRole = (role: 'admin' | 'drawer') => {
    global.fetch = vi.fn().mockResolvedValue({ status: 200, ok: true, json: () => Promise.resolve({ username: 'test', role, expires_in: 3600 }) } as Response);
    render(
        <AuthenticationProvider>
            <LocalizationProvider resources={{ english: English, german: English }}>
                <RequireAdmin>
                    <div>admin content</div>
                </RequireAdmin>
            </LocalizationProvider>
        </AuthenticationProvider>
    );
};

describe('RequireAdmin', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('shows the page to an admin', async () => {
        renderAsRole('admin');

        expect(await screen.findByText('admin content')).toBeInTheDocument();
        expect(screen.queryByText(English.global.not_allowed.message)).not.toBeInTheDocument();
    });

    test('tells a drawer that the page is for admins only', async () => {
        renderAsRole('drawer');

        expect(await screen.findByText(English.global.not_allowed.message)).toBeInTheDocument();
        expect(screen.queryByText('admin content')).not.toBeInTheDocument();
    });
});
