import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  setActiveOrgId: (orgId: string) => void;
  refreshAuthContext: () => Promise<void>;
  signOut: () => Promise<void>;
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

  const loadUserContext = useCallback(async (nextSession: Session | null) => {
    setSession(nextSession);
    if (!nextSession?.user) {
      setProfile(null);
      setMemberships([]);
      setIsLoading(false);
      return;
    }

    try {
      const nextProfile = await fetchMyProfile(nextSession.user.id);
      setProfile(nextProfile);
      if (nextProfile) {
        const nextMemberships = await fetchMyMemberships(nextProfile.id);
        setMemberships(nextMemberships);
      } else {
        setMemberships([]);
      }
    } catch (error) {
      console.error('Failed to load auth context:', error);
      setMemberships([]);
    } finally {
      setIsLoading(false);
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
