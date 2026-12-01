import { FormEvent, useContext, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ApiAuthExpiredError, ApiResponseError, apiFetch } from '../../api';
import { PasswordStrengthMeter } from '../../components/PasswordStrengthMeter';
import { ConfirmDialog } from '../../dialogs/ConfirmDialog';
import { useAuthenticatedResource } from '../../hooks/useAuthenticatedResource';
import { useAuthentication } from '../../hooks/useAuthentication';
import { usePasswordStrength } from '../../hooks/usePasswordStrength';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { RejectionSchema, type Role, type UserSummary, UserSummaryArraySchema, UserSummarySchema } from '../../schemas';

const REJECTION_REASONS = ['username_taken', 'last_admin', 'own_account', 'invalid_username', 'password_too_short', 'password_too_long', 'password_too_weak', 'unknown_user'];

type UserChange = { kind: 'role' | 'active' | 'password'; user: UserSummary };

const byUsername = (first: UserSummary, second: UserSummary) => first.username.localeCompare(second.username);

export const UsersView = () => {
    const localizationContext = useContext(LocalizationContext);
    const translate = localizationContext.translate;
    const auth = useAuthentication();
    const { resource: users, hasLoadError, replace } = useAuthenticatedResource('/users', UserSummaryArraySchema, { requiresAdmin: true });
    const [newUsername, setNewUsername] = useState<string>('');
    const [newPassword, setNewPassword] = useState<string>('');
    const [newRole, setNewRole] = useState<Role>('drawer');
    const [pendingChange, setPendingChange] = useState<UserChange | null>(null);
    const [resetPassword, setResetPassword] = useState<string>('');
    const newPasswordStrength = usePasswordStrength(newPassword);
    const resetPasswordStrength = usePasswordStrength(resetPassword);

    const showRejection = async (error: unknown) => {
        // a refused change drops the admin pages if the role is gone, and is reported as failed otherwise
        if (error instanceof ApiAuthExpiredError) {
            auth.recheckRole();
        }
        const body: unknown = error instanceof ApiResponseError ? await error.response.json().catch(() => undefined) : undefined;
        const reason = RejectionSchema.safeParse(body).data?.reason;
        const messageKey = reason !== undefined && REJECTION_REASONS.includes(reason) ? `admin.users.errors.${reason}` : 'admin.users.errors.failed';
        toast.error(translate(messageKey), { duration: 6000 });
    };

    const showChangedUser = (changedUser: UserSummary, messageKey: string) => {
        replace((current) => (current ?? []).map((user) => (user.id === changedUser.id ? changedUser : user)));
        toast.success(translate(messageKey));
        // a demoted own account loses the admin pages right away instead of on its next rejected request
        if (changedUser.username === auth.username && changedUser.role !== 'admin') {
            auth.recheckRole();
        }
    };

    const createUser = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        apiFetch('/users', UserSummarySchema, { method: 'POST', body: { username: newUsername, password: newPassword, role: newRole } })
            .then((createdUser) => {
                replace((current) => [...(current ?? []), createdUser].sort(byUsername));
                setNewUsername('');
                setNewPassword('');
                setNewRole('drawer');
                toast.success(translate('admin.users.messages.created'));
            })
            .catch(showRejection);
    };

    const closeDialog = () => {
        setPendingChange(null);
        setResetPassword('');
    };

    const confirmChange = () => {
        if (pendingChange === null) {
            return;
        }
        const { kind, user } = pendingChange;
        if (kind === 'password') {
            apiFetch(`/users/${user.id}/password`, { method: 'PUT', body: { password: resetPassword } })
                .then(() => {
                    closeDialog();
                    toast.success(translate('admin.users.messages.password_reset'));
                })
                .catch(showRejection);
            return;
        }
        closeDialog();
        if (kind === 'role') {
            apiFetch(`/users/${user.id}/role`, UserSummarySchema, { method: 'PUT', body: { role: user.role === 'admin' ? 'drawer' : 'admin' } })
                .then((changedUser) => showChangedUser(changedUser, 'admin.users.messages.role_changed'))
                .catch(showRejection);
        } else {
            apiFetch(`/users/${user.id}/active`, UserSummarySchema, { method: 'PUT', body: { active: !user.active } })
                .then((changedUser) => showChangedUser(changedUser, changedUser.active ? 'admin.users.messages.activated' : 'admin.users.messages.deactivated'))
                .catch(showRejection);
        }
    };

    if (users === null) {
        return hasLoadError ? (
            <p role="alert" className="text-destructive">
                {translate('admin.users.load_error')}
            </p>
        ) : (
            <p role="status" className="text-muted-foreground">
                {translate('admin.users.loading')}
            </p>
        );
    }

    const dialogKey =
        pendingChange &&
        {
            role: pendingChange.user.role === 'admin' ? 'make_drawer' : 'make_admin',
            active: pendingChange.user.active ? 'deactivate' : 'activate',
            password: 'reset_password',
        }[pendingChange.kind];
    const dialogUsername = pendingChange?.user.username ?? '';

    return (
        <div className="flex flex-col gap-7">
            <ConfirmDialog
                isOpen={pendingChange !== null}
                title={dialogKey ? translate(`admin.users.dialogs.${dialogKey}_title`, [dialogUsername]) : ''}
                text={dialogKey ? translate(`admin.users.dialogs.${dialogKey}_text`, [dialogUsername]) : ''}
                confirmLabel={translate('admin.users.dialogs.confirm')}
                cancelLabel={translate('admin.users.dialogs.cancel')}
                isConfirmDisabled={pendingChange?.kind === 'password' && resetPassword === ''}
                onConfirm={confirmChange}
                onCancel={closeDialog}
            >
                {pendingChange?.kind === 'password' && (
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="reset-password-input">{translate('admin.users.dialogs.new_password')}</Label>
                        <Input id="reset-password-input" type="password" autoComplete="new-password" value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} />
                        <PasswordStrengthMeter score={resetPasswordStrength.score} />
                    </div>
                )}
            </ConfirmDialog>
            <div className="flex flex-col gap-2">
                <h1 className="font-display text-[40px] font-bold leading-[1.1]">{translate('admin.users.title')}</h1>
                <p className="max-w-[640px] text-muted-foreground">{translate('admin.users.lead')}</p>
            </div>
            <div className="overflow-x-auto rounded-2xl border bg-card px-6 py-3">
                <table className="w-full text-left">
                    <thead className="text-sm text-muted-foreground">
                        <tr>
                            <th className="py-2 pr-4 font-medium">{translate('admin.users.columns.username')}</th>
                            <th className="py-2 pr-4 font-medium">{translate('admin.users.columns.role')}</th>
                            <th className="py-2 pr-4 font-medium">{translate('admin.users.columns.state')}</th>
                            <th className="py-2 font-medium">{translate('admin.users.columns.actions')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map((user) => {
                            const isOwnAccount = user.username === auth.username;
                            return (
                                <tr key={user.id} className="border-t border-border-subtle">
                                    <td className="py-3 pr-4 font-semibold">
                                        {user.username} {isOwnAccount && <span className="font-normal text-muted-foreground">{translate('admin.users.own_account')}</span>}
                                    </td>
                                    <td className="py-3 pr-4">{translate(`admin.users.roles.${user.role}`)}</td>
                                    <td className={cn('py-3 pr-4', user.active ? 'text-foreground' : 'text-muted-foreground')}>
                                        {translate(user.active ? 'admin.users.states.active' : 'admin.users.states.inactive')}
                                    </td>
                                    <td className="flex flex-wrap gap-2 py-3">
                                        <Button variant="outline" onClick={() => setPendingChange({ kind: 'role', user })}>
                                            {translate(user.role === 'admin' ? 'admin.users.actions.make_drawer' : 'admin.users.actions.make_admin')}
                                        </Button>
                                        {/* the own password changes in the settings, which keeps the current session */}
                                        {!isOwnAccount && (
                                            <>
                                                <Button variant="outline" onClick={() => setPendingChange({ kind: 'password', user })}>
                                                    {translate('admin.users.actions.reset_password')}
                                                </Button>
                                                <Button variant={user.active ? 'destructive' : 'outline'} onClick={() => setPendingChange({ kind: 'active', user })}>
                                                    {translate(user.active ? 'admin.users.actions.deactivate' : 'admin.users.actions.activate')}
                                                </Button>
                                            </>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <form onSubmit={createUser} className="flex max-w-[560px] flex-col gap-[18px] rounded-2xl border bg-card p-6">
                <h2 className="font-display text-[22px] font-bold">{translate('admin.users.create.headline')}</h2>
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="new-username-input">{translate('admin.users.create.username')}</Label>
                    <Input id="new-username-input" autoComplete="off" value={newUsername} onChange={(event) => setNewUsername(event.target.value)} required />
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="new-password-input">{translate('admin.users.create.password')}</Label>
                    <Input id="new-password-input" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
                    <PasswordStrengthMeter score={newPasswordStrength.score} />
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="new-role-select">{translate('admin.users.create.role')}</Label>
                    <div className="relative">
                        <select
                            id="new-role-select"
                            value={newRole}
                            onChange={(event) => setNewRole(event.target.value as Role)}
                            className="h-12 w-full appearance-none rounded-[10px] border border-input bg-background px-3.5 pr-10 text-[15px] text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                            <option value="drawer">{translate('admin.users.roles.drawer')}</option>
                            <option value="admin">{translate('admin.users.roles.admin')}</option>
                        </select>
                        <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    </div>
                </div>
                <Button type="submit" size="lg">
                    {translate('admin.users.create.submit')}
                </Button>
            </form>
        </div>
    );
};
