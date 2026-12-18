import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AppRole } from '@/lib/permissions';
import { supabase } from '@/lib/supabase/client';
import {
  fetchMyProfile,
  type ProfileRow,
  signOut as authSignOut,
} from '@/services/auth.service';
import {
  fetchMyMemberships,
  type OrganizationRow,
  type UserMembershipWithOrg,
} from '@/services/organization.service';

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  memberships: readonly UserMembershipWithOrg[];
  activeOrg: OrganizationRow | null;
  activeRole: AppRole | null;
  isLoading: boolean;
  authCallbackErrorKey?: string | null;
  clearAuthCallbackError?: () => void;
  setActiveOrgId: (orgId: string) => void;
  refreshAuthContext: () => Promise<void>;
  signOut: () => Promise<void>;
}

function readAuthCallbackErrorKey(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const searchParams = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashRaw);

  const errorCode = searchParams.get('error_code') ?? hashParams.get('error_code') ?? '';
  const errorName = searchParams.get('error') ?? hashParams.get('error') ?? '';
  if (!errorCode && !errorName) {
    return null;
  }

  // Strip one-time auth error params from the URL so refresh doesn't replay stale errors.
  searchParams.delete('error');
  searchParams.delete('error_code');
  searchParams.delete('error_description');
  const cleanSearch = searchParams.toString();
  const nextUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`;
  window.history.replaceState({}, document.title, nextUrl);

  if (errorCode === 'otp_expired' || errorName === 'access_denied') {
    return 'errors.linkExpired';
  }
  return 'errors.auth';
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ACTIVE_ORG_STORAGE_KEY = 'supply_sarthi_active_org_id';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [memberships, setMemberships] = useState<UserMembershipWithOrg[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_ORG_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(true);
  const [authCallbackErrorKey, setAuthCallbackErrorKey] = useState<string | null>(() =>
    readAuthCallbackErrorKey(),
  );
  const requestSeqRef = useRef(0);

  const clearAuthCallbackError = useCallback(() => {
    setAuthCallbackErrorKey(null);
  }, []);

  const loadUserContext = useCallback(async (nextSession: Session | null) => {
    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;
    setSession(nextSession);
    if (!nextSession?.user) {
      setProfile(null);
      setMemberships([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const nextProfile = await fetchMyProfile(nextSession.user.id);
      if (seq !== requestSeqRef.current) {
        return;
      }
      setProfile(nextProfile);
      if (nextProfile) {
        const nextMemberships = await fetchMyMemberships(nextProfile.id);
        if (seq !== requestSeqRef.current) {
          return;
        }
        setMemberships(nextMemberships);
      } else {
        setMemberships([]);
      }
    } catch (error) {
      if (seq !== requestSeqRef.current) {
        return;
      }
      console.error('Failed to load auth context:', error);
      setMemberships([]);
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        void loadUserContext(data.session);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        void loadUserContext(nextSession);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const setActiveOrgId = useCallback((orgId: string) => {
    setSelectedOrgId(orgId);
    try {
      window.localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
    } catch {
      // Ignore storage failures
    }
  }, []);

  const refreshAuthContext = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await loadUserContext(data.session);
  }, [loadUserContext]);

  const signOut = useCallback(async () => {
    await authSignOut();
    setSession(null);
    setProfile(null);
    setMemberships([]);
  }, []);

  const activeMembership = useMemo(() => {
    if (memberships.length === 0) {
      return null;
    }
    if (selectedOrgId) {
      const match = memberships.find((m) => m.organization_id === selectedOrgId);
      if (match) {
        return match;
      }
    }
    return memberships[0] ?? null;
  }, [memberships, selectedOrgId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      memberships,
      activeOrg: activeMembership?.organization ?? null,
      activeRole: activeMembership?.role ?? null,
      isLoading,
      authCallbackErrorKey,
      clearAuthCallbackError,
      setActiveOrgId,
      refreshAuthContext,
      signOut,
    }),
    [
      session,
      profile,
      memberships,
      activeMembership,
      isLoading,
      authCallbackErrorKey,
      clearAuthCallbackError,
      setActiveOrgId,
      refreshAuthContext,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
