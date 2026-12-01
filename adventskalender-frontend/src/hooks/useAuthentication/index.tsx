import { createContext, useContext } from 'react';

export interface SigninCallbacks {
    onSuccess: VoidFunction;
    onInvalidCredentials: VoidFunction;
    onRateLimited: (waitTimeSeconds: number) => void;
    onError: VoidFunction;
}

interface AuthContextType {
    isAuthenticated: boolean;
    isLoading: boolean;
    username: string | null;
    isAdmin: boolean;
    expiresIn: number | null;
    hasSessionExpired: boolean;
    signin: (user: string, password: string, callbacks: SigninCallbacks) => void;
    signout: (callback: VoidFunction) => void;
    expireSession: VoidFunction;
    refresh: (successCallback: (expiresIn: number) => void, failCallback: VoidFunction) => void;
    recheckRole: VoidFunction;
}

export const AuthenticationContext = createContext<AuthContextType>(null!);

export const useAuthentication = () => {
    return useContext(AuthenticationContext);
};
