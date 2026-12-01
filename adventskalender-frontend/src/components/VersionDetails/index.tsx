import { useEffect, useEffectEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { API_BACKEND_URL, ApiAuthExpiredError, apiFetch, VersionInformation } from '../../api';
import packageJson from '../../../package.json';
import { LocalizedText } from '../LocalizedText';
import { VersionInformationSchema, AuditEventCountSchema, WinnerLimitsSchema } from '../../schemas';
import { useAuthentication } from '../../hooks/useAuthentication';

export const VersionDetails = () => {
    const [backendVersionInformation, setBackendVersionInformation] = useState<VersionInformation>({
        backend_version: 'unknown',
        backend_arch: 'unknown',
        rustc_version: 'unknown',
        build_date: 'unknown',
        build_time: 'unknown',
    });
    const [auditEventCount, setAuditEventCount] = useState<number>(0);
    const [defaultWinnerLimit, setDefaultWinnerLimit] = useState<number | null>(null);
    const auth = useAuthentication();
    const navigate = useNavigate();

    const logoutUser = useEffectEvent(() => {
        auth.signout(() => navigate('/'));
    });

    useEffect(() => {
        // without version information from the backend, the placeholder values stay visible
        apiFetch('/version', VersionInformationSchema)
            .then(setBackendVersionInformation)
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        apiFetch('/audit/count', AuditEventCountSchema)
            .then((auditEvents) => setAuditEventCount(auditEvents.count))
            .catch((error: unknown) => {
                // if it seems that we are not authorized, invalidate the session. By invalidating the session,
                // the user should automatically be redirected to the login page
                if (error instanceof ApiAuthExpiredError) {
                    logoutUser();
                }
            });
    }, []);

    useEffect(() => {
        // the audit count request already handles an ended session
        apiFetch('/winner-limits', WinnerLimitsSchema)
            .then((limits) => setDefaultWinnerLimit(limits.default_max_winners))
            .catch(() => undefined);
    }, []);

    const sections: { headlineKey: string; rows: [string, string | number][] }[] = [
        {
            headlineKey: 'version.card.headline',
            rows: [
                ['version.card.categories.frontend_version', packageJson.version],
                ['version.card.categories.backend_version', backendVersionInformation.backend_version],
                ['version.card.categories.backend_arch', backendVersionInformation.backend_arch],
                ['version.card.categories.backend_rustc_version', backendVersionInformation.rustc_version],
                ['version.card.categories.frontend_build_date_time', __BUILD_DATE__],
                ['version.card.categories.backend_build_date_time', `${backendVersionInformation.build_date} ${backendVersionInformation.build_time}`],
            ],
        },
        {
            headlineKey: 'configuration.card.headline',
            rows: [
                ['configuration.card.categories.used_backend_base_url', API_BACKEND_URL],
                ['configuration.card.categories.number_of_audit_events', auditEventCount],
                ['configuration.card.categories.default_winners_per_day', defaultWinnerLimit ?? '–'],
            ],
        },
    ];

    return (
        <div className="flex flex-col gap-6">
            {sections.map(({ headlineKey, rows }) => (
                <section key={headlineKey} className="rounded-2xl border bg-card p-6">
                    <h2 className="mb-3 font-display text-[22px] font-bold">
                        <LocalizedText translationKey={headlineKey} />
                    </h2>
                    <dl className="flex flex-col">
                        {rows.map(([labelKey, value]) => (
                            <div key={labelKey} className="flex justify-between gap-4 border-b border-border-subtle py-2.5 last:border-b-0 last:pb-0">
                                <dt className="text-muted-foreground">
                                    <LocalizedText translationKey={labelKey} />
                                </dt>
                                <dd className="text-right font-medium [overflow-wrap:anywhere]">{value}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
            ))}
            <p className="text-center text-xs font-medium text-muted-foreground">
                {'Crafted with \u2764 in Düsseldorf.\u00a0'}
                Get the source code at{' '}
                <a href={'https://github.com/flying7eleven/adventskalender'} target={'_blank'} rel="noreferrer">
                    GitHub
                </a>
                .
            </p>
        </div>
    );
};
