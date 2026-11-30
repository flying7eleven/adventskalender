import { createContext, useContext } from 'react';

export type Theme = 'dark' | 'light';

interface ThemeContextType {
    theme: Theme;
    setTheme: (theme: Theme) => void;
}

export const ThemeContext = createContext<ThemeContextType>({
    theme: 'dark',
    setTheme: () => null,
});

export const useTheme = () => {
    return useContext(ThemeContext);
};
