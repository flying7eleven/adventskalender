import { LocalizationProvider } from '../../provider/LocalizationProvider';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import English from '../../languages/en.json';
import German from '../../languages/de.json';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { ThemeProvider } from '../../provider/ThemeProvider';
import { RequireAuthentication } from '../RequireAuthentication';
import { AuthenticatedView } from '../../views/AuthenticatedView';
import { CalendarView } from '../../views/CalendarView';
import { PastWinnersView } from '../../views/PastWinnersView';
import { SettingsView } from '../../views/SettingsView';
import { LoginView } from '../../views/LoginView';
import { WinnerLimitsView } from '../../views/WinnerLimitsView';
import { UsersView } from '../../views/UsersView';
import { RequireAdmin } from '../RequireAdmin';
import { Toaster } from '@/components/ui/sonner';

export const App = () => {
    return (
        <BrowserRouter>
            <ThemeProvider storageKey="adventskalender-ui-theme">
                <LocalizationProvider resources={{ english: English, german: German }}>
                    <AuthenticationProvider>
                        <Toaster position="bottom-right" />
                        <Routes>
                            <Route>
                                <Route
                                    path="/"
                                    element={
                                        <RequireAuthentication>
                                            <AuthenticatedView content={<CalendarView />} />
                                        </RequireAuthentication>
                                    }
                                />
                                <Route
                                    path="/winners"
                                    element={
                                        <RequireAuthentication>
                                            <AuthenticatedView content={<PastWinnersView />} />
                                        </RequireAuthentication>
                                    }
                                />
                                <Route path="/calendar" element={<Navigate to="/winners" replace />} />
                                <Route path="/version" element={<Navigate to="/settings" replace />} />
                                <Route
                                    path="/settings"
                                    element={
                                        <RequireAuthentication>
                                            <AuthenticatedView content={<SettingsView />} />
                                        </RequireAuthentication>
                                    }
                                />
                                <Route
                                    path="/admin/limits"
                                    element={
                                        <RequireAuthentication>
                                            <AuthenticatedView
                                                content={
                                                    <RequireAdmin>
                                                        <WinnerLimitsView />
                                                    </RequireAdmin>
                                                }
                                            />
                                        </RequireAuthentication>
                                    }
                                />
                                <Route
                                    path="/admin/users"
                                    element={
                                        <RequireAuthentication>
                                            <AuthenticatedView
                                                content={
                                                    <RequireAdmin>
                                                        <UsersView />
                                                    </RequireAdmin>
                                                }
                                            />
                                        </RequireAuthentication>
                                    }
                                />
                                <Route path="/login" element={<LoginView />} />
                            </Route>
                        </Routes>
                    </AuthenticationProvider>
                </LocalizationProvider>
            </ThemeProvider>
        </BrowserRouter>
    );
};
