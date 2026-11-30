import { useEffect, useState } from 'react';
import { Theme, ThemeContext } from '../hooks/useTheme';

type ThemeProviderProps = {
    children: React.ReactNode;
    storageKey?: string;
};

// the theme is always the user's own choice: dark unless they picked light, independent of the browser or OS setting
const readStoredTheme = (storageKey: string): Theme => (localStorage.getItem(storageKey) === 'light' ? 'light' : 'dark');

export function ThemeProvider({ children, storageKey = 'ui-theme', ...props }: ThemeProviderProps) {
    const [theme, setTheme] = useState<Theme>(() => readStoredTheme(storageKey));

    useEffect(() => {
        const root = window.document.documentElement;
        root.classList.remove('light', 'dark');
        root.classList.add(theme);
    }, [theme]);

    const value = {
        theme,
        setTheme: (newTheme: Theme) => {
            localStorage.setItem(storageKey, newTheme);
            setTheme(newTheme);
        },
    };

    return (
        <ThemeContext.Provider {...props} value={value}>
            {children}
        </ThemeContext.Provider>
    );
}
