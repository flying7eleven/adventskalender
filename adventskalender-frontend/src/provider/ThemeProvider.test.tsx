import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ThemeProvider } from './ThemeProvider';
import { useTheme } from '../hooks/useTheme';

const STORAGE_KEY = 'test-ui-theme';

const ThemeProbe = () => {
    const { theme, setTheme } = useTheme();
    return (
        <>
            <p data-testid="theme">{theme}</p>
            <button onClick={() => setTheme('light')}>light</button>
        </>
    );
};

const renderProvider = () =>
    render(
        <ThemeProvider storageKey={STORAGE_KEY}>
            <ThemeProbe />
        </ThemeProvider>
    );

describe('ThemeProvider', () => {
    beforeEach(() => {
        localStorage.clear();
        document.documentElement.classList.remove('light', 'dark');
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('starts in the dark theme without asking the browser for its color scheme', () => {
        const matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
        window.matchMedia = matchMedia;
        renderProvider();

        expect(screen.getByTestId('theme')).toHaveTextContent('dark');
        expect(document.documentElement).toHaveClass('dark');
        expect(matchMedia).not.toHaveBeenCalled();
    });

    test('keeps the light theme the user chose before', () => {
        localStorage.setItem(STORAGE_KEY, 'light');
        renderProvider();

        expect(screen.getByTestId('theme')).toHaveTextContent('light');
        expect(document.documentElement).toHaveClass('light');
        expect(document.documentElement).not.toHaveClass('dark');
    });

    test.each(['system', 'unknown'])('starts in the dark theme when %s is stored', (storedTheme) => {
        localStorage.setItem(STORAGE_KEY, storedTheme);
        renderProvider();

        expect(screen.getByTestId('theme')).toHaveTextContent('dark');
        expect(document.documentElement).toHaveClass('dark');
    });

    test('applies and remembers the theme the user selects', async () => {
        renderProvider();

        await userEvent.setup().click(screen.getByRole('button', { name: 'light' }));

        expect(localStorage.getItem(STORAGE_KEY)).toBe('light');
        expect(screen.getByTestId('theme')).toHaveTextContent('light');
        expect(document.documentElement).toHaveClass('light');
        expect(document.documentElement).not.toHaveClass('dark');
    });
});
