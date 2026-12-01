import { useEffect, useState } from 'react';

interface PasswordStrength {
    // the zxcvbn score from 0 to 4, null without a password or before the first estimation arrived
    score: number | null;
    // the estimation could not be loaded; the score is then 0 and the backend still validates the password
    estimationFailed: boolean;
}

const NO_ESTIMATION: PasswordStrength = { score: null, estimationFailed: false };

// the last estimation stays while the one of a changed password loads, so the meter does not flicker while typing
export const usePasswordStrength = (password: string): PasswordStrength => {
    const [strength, setStrength] = useState<PasswordStrength>(NO_ESTIMATION);

    useEffect(() => {
        if (!password) {
            return;
        }
        let isCurrent = true;
        // loaded on demand to keep the large zxcvbn dictionary out of the entry bundle
        import('zxcvbn')
            .then(({ default: zxcvbn }) => isCurrent && setStrength({ score: zxcvbn(password).score, estimationFailed: false }))
            .catch(() => isCurrent && setStrength({ score: 0, estimationFailed: true }));
        return () => {
            isCurrent = false;
        };
    }, [password]);

    return password ? strength : NO_ESTIMATION;
};
