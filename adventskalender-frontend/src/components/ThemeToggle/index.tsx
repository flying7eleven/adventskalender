import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/useTheme';
import { LocalizedText } from '@/components/LocalizedText';

export function ThemeToggle() {
    const { theme, setTheme } = useTheme();
    const isDark = theme === 'dark';

    return (
        <Button variant="outline" size="icon" onClick={() => setTheme(isDark ? 'light' : 'dark')}>
            {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            <span className="sr-only">
                <LocalizedText translationKey={isDark ? 'global.theme_toggle.switch_to_light' : 'global.theme_toggle.switch_to_dark'} />
            </span>
        </Button>
    );
}
