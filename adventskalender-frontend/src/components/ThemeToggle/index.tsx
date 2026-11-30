import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/useTheme';
import { LocalizedText } from '@/components/LocalizedText';

export function ThemeToggle() {
    const { theme, resolvedTheme, setTheme } = useTheme();

    const toggleTheme = () => {
        if (theme === 'light') {
            setTheme('dark');
        } else if (theme === 'dark') {
            setTheme('system');
        } else {
            setTheme('light');
        }
    };

    return (
        <Button variant="outline" size="icon" onClick={toggleTheme}>
            {resolvedTheme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            <span className="sr-only">
                <LocalizedText
                    translationKey={theme === 'light' ? 'global.theme_toggle.switch_to_dark' : theme === 'dark' ? 'global.theme_toggle.switch_to_system' : 'global.theme_toggle.switch_to_light'}
                />
            </span>
        </Button>
    );
}
