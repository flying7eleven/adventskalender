import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ThemeToggle } from './index';
import { ThemeProvider } from '../../provider/ThemeProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';

const STORAGE_KEY = 'test-ui-theme';
const labels = English.global.theme_toggle;

const renderToggle = () =>
    render(
        <ThemeProvider storageKey={STORAGE_KEY}>
            <LocalizationProvider resources={{ english: English, german: German }}>
                <ThemeToggle />
            </LocalizationProvider>
        </ThemeProvider>
    );

describe('ThemeToggle', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('switches between the dark and the light theme and keeps the choice', async () => {
        renderToggle();
        const user = userEvent.setup();
        const root = document.documentElement;
        expect(root).toHaveClass('dark');

        await user.click(screen.getByRole('button', { name: labels.switch_to_light }));
        expect(root).toHaveClass('light');
        expect(root).not.toHaveClass('dark');
        expect(localStorage.getItem(STORAGE_KEY)).toBe('light');

        await user.click(screen.getByRole('button', { name: labels.switch_to_dark }));
        expect(root).toHaveClass('dark');
        expect(root).not.toHaveClass('light');
        expect(localStorage.getItem(STORAGE_KEY)).toBe('dark');
        expect(screen.getByRole('button', { name: labels.switch_to_light })).toBeInTheDocument();
    });

    test('names the next theme in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        localStorage.setItem(STORAGE_KEY, 'light');
        renderToggle();

        expect(screen.getByRole('button', { name: German.global.theme_toggle.switch_to_dark })).toBeInTheDocument();
    });
});
