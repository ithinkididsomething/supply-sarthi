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
import { type AppRole, isPrimaryRole, type PrimaryRole } from '@/lib/permissions';
import {
  DEMO_PROFILE_ID,
  DEMO_USER_ID,
  makeDemoMemberships,
  setDemoSessionActive,
} from '@/lib/demo/hackathonData';
import { supabase } from '@/lib/supabase/client';
import { type ProfileRow, signOut as authSignOut } from '@/services/auth.service';
import {
  fetchMyContext,
  type OrganizationRow,
  type UserMembershipWithOrg,
} from '@/services/organization.service';

export type AuthContextStatus = 'loading' | 'ready' | 'error';

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  memberships: readonly UserMembershipWithOrg[];
  pendingInvitations: readonly UserMembershipWithOrg[];
  disabledMemberships: readonly UserMembershipWithOrg[];
  activeOrg: OrganizationRow | null;
  activeRole: AppRole | null;
  contextStatus: AuthContextStatus;
  contextError: string | null;
  authCallbackErrorKey?: string | null;
  clearAuthCallbackError?: () => void;
  setActiveOrgId: (orgId: string) => void;
  refreshAuthContext: () => Promise<void>;
  retryLoadContext: () => Promise<void>;
  signOut: () => Promise<void>;
  isDemoSession?: boolean;
  signInDemo?: (role?: PrimaryRole) => void;
  setDemoRole?: (role: PrimaryRole) => void;
}

const DEMO_USER: User = {
  id: DEMO_USER_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'demo@supplysarthi.local',
  app_metadata: { provider: 'email' },
  user_metadata: { full_name: 'Hackathon Presenter' },
  created_at: new Date().toISOString(),
};

const DEMO_PROFILE: ProfileRow = {
  id: DEMO_PROFILE_ID,
  auth_user_id: DEMO_USER_ID,
  full_name: 'Hackathon Presenter',
  email: 'demo@supplysarthi.local',
  phone: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const DEMO_ACTIVE_KEY = 'ss_demo_session_active';

function readDemoActiveStorage(): boolean {
  if (typeof window === 'undefined' || import.meta.env.MODE === 'test') {
    return false;
  }
  try {
    return window.sessionStorage.getItem(DEMO_ACTIVE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDemoActiveStorage(active: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.sessionStorage.setItem(DEMO_ACTIVE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(DEMO_ACTIVE_KEY);
    }
  } catch {
    // Ignore storage failures
  }
}

interface CachedUserContext {
  profile: ProfileRow | null;
  memberships: UserMembershipWithOrg[];
  pendingInvitations: UserMembershipWithOrg[];
  disabledMemberships: UserMembershipWithOrg[];
}

interface LastGoodContext extends CachedUserContext {
  userId: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ACTIVE_ORG_STORAGE_KEY = 'supply_sarthi_active_org_id';
const AUTH_CONTEXT_CACHE_PREFIX = 'supply_sarthi_auth_context_v1:';
const AUTH_CONTEXT_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const TRANSIENT_RETRY_DELAYS_MS = [250, 750] as const;
const PROFILE_MISSING_RETRY_DELAYS_MS = [400, 800, 1200, 1500, 1500] as const;

interface StoredUserContext extends CachedUserContext {
  cachedAt?: number;
}

function getCacheKey(userId: string): string {
  return `${AUTH_CONTEXT_CACHE_PREFIX}${userId}`;
}

function readCachedContext(userId: string): CachedUserContext | null {
  try {
    const raw = window.localStorage.getItem(getCacheKey(userId));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredUserContext>;
    if (!Array.isArray(parsed.memberships)) {
      return null;
    }
    if (
      typeof parsed.cachedAt === 'number' &&
      Date.now() - parsed.cachedAt > AUTH_CONTEXT_CACHE_TTL_MS
    ) {
      window.localStorage.removeItem(getCacheKey(userId));
      return null;
    }
    return {
      profile: parsed.profile ?? null,
      memberships: parsed.memberships,
      pendingInvitations: Array.isArray(parsed.pendingInvitations)
        ? parsed.pendingInvitations
        : [],
      disabledMemberships: Array.isArray(parsed.disabledMemberships)
        ? parsed.disabledMemberships
        : [],
    };
  } catch {
    return null;
  }
}

function writeCachedContext(userId: string, ctx: CachedUserContext): void {
  try {
    // Strip contact PII (email/phone) from localStorage cache to reduce XSS/storage exposure
    const sanitizedProfile: ProfileRow | null = ctx.profile
      ? { ...ctx.profile, email: '', phone: null }
      : null;
    const payload: StoredUserContext = {
      ...ctx,
      profile: sanitizedProfile,
      cachedAt: Date.now(),
    };
    window.localStorage.setItem(getCacheKey(userId), JSON.stringify(payload));
  } catch {
    // Ignore storage failures
  }
}

function removeCachedContext(userId: string | null): void {
  if (!userId) {
    return;
  }
  try {
    window.localStorage.removeItem(getCacheKey(userId));
  } catch {
    // Ignore storage failures
  }
}

function clearActiveOrgStorage(): void {
  try {
    window.localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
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

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return msg;
    }
  }
  return fallback;
}

function shouldRetryTransientError(error: unknown): boolean {
  const errObj = error as { status?: number; code?: string } | null;
  if (errObj?.code === '42501') {
    return false;
  }
  if (typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 500) {
    return errObj.status === 408 || errObj.status === 429;
  }
  return true;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function fetchContextWithRetry(isStale: () => boolean): Promise<CachedUserContext> {
  let transientAttempts = 0;
  let profileMissingAttempts = 0;

  while (true) {
    try {
      const ctx = await fetchMyContext();
      if (ctx.profile === null) {
        const delay = PROFILE_MISSING_RETRY_DELAYS_MS[profileMissingAttempts];
        if (delay !== undefined && !isStale()) {
          profileMissingAttempts += 1;
          await sleep(delay);
          if (isStale()) {
            throw new Error('Stale context request');
          }
          continue;
        }
        throw new Error('Profile not initialized yet');
      }

      return {
        profile: ctx.profile,
        memberships: ctx.memberships,
        pendingInvitations: ctx.pending_invitations,
        disabledMemberships: ctx.disabled_memberships,
      };
    } catch (error) {
      if (isStale()) {
        throw error;
      }
      const errMsg = error instanceof Error ? error.message : '';
      if (errMsg === 'Profile not initialized yet' || !shouldRetryTransientError(error)) {
        throw error;
      }
      const delay = TRANSIENT_RETRY_DELAYS_MS[transientAttempts];
      if (delay === undefined) {
        throw error;
      }
      transientAttempts += 1;
      await sleep(delay);
      if (isStale()) {
        throw new Error('Stale context request');
      }
    }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [memberships, setMemberships] = useState<UserMembershipWithOrg[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<UserMembershipWithOrg[]>([]);
  const [disabledMemberships, setDisabledMemberships] = useState<UserMembershipWithOrg[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_ORG_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [contextStatus, setContextStatus] = useState<AuthContextStatus>('loading');
  const [contextError, setContextError] = useState<string | null>(null);
  const [authCallbackErrorKey, setAuthCallbackErrorKey] = useState<string | null>(() =>
    readAuthCallbackErrorKey(),
  );

  const requestSeqRef = useRef(0);
  const currentUserIdRef = useRef<string | null>(null);
  const lastGoodContextRef = useRef<LastGoodContext | null>(null);
  const hasBootstrappedRef = useRef(false);

  const clearAuthCallbackError = useCallback(() => {
    setAuthCallbackErrorKey(null);
  }, []);

  const applyContext = useCallback((userId: string, ctx: CachedUserContext) => {
    lastGoodContextRef.current = { userId, ...ctx };
    setProfile(ctx.profile);
    setMemberships(ctx.memberships);
    setPendingInvitations(ctx.pendingInvitations);
    setDisabledMemberships(ctx.disabledMemberships);
    setContextError(null);
    setContextStatus('ready');
    writeCachedContext(userId, ctx);
  }, []);

  const clearUserState = useCallback(() => {
    currentUserIdRef.current = null;
    lastGoodContextRef.current = null;
    setProfile(null);
    setMemberships([]);
    setPendingInvitations([]);
    setDisabledMemberships([]);
  }, []);

  const [demoRole, setDemoRoleState] = useState<PrimaryRole>(() => {
    try {
      const saved = window.localStorage.getItem('ss_demo_role') as AppRole | null;
      return isPrimaryRole(saved) ? saved : 'warehouse_manager';
    } catch {
      return 'warehouse_manager';
    }
  });
  const [isDemoSession, setIsDemoSession] = useState(false);

  const activateDemoSession = useCallback((role: PrimaryRole) => {
    setDemoRoleState(role);
    setDemoSessionActive(true);
    setIsDemoSession(true);
    writeDemoActiveStorage(true);
    try {
      window.localStorage.setItem('ss_demo_role', role);
    } catch {
      // Ignore storage failures
    }
    setSession({
      access_token: 'demo-token',
      token_type: 'bearer',
      expires_in: 86400,
      refresh_token: 'demo-refresh',
      user: DEMO_USER,
    });
    currentUserIdRef.current = DEMO_USER_ID;
    setProfile(DEMO_PROFILE);
    setMemberships(makeDemoMemberships(role));
    setPendingInvitations([]);
    setDisabledMemberships([]);
    setContextError(null);
    setContextStatus('ready');
  }, []);

  const signInDemo = useCallback(
    (role?: PrimaryRole) => {
      activateDemoSession(role ?? demoRole);
    },
    [activateDemoSession, demoRole],
  );

  const setDemoRole = useCallback(
    (role: PrimaryRole) => {
      setDemoRoleState(role);
      try {
        window.localStorage.setItem('ss_demo_role', role);
      } catch {
        // Ignore storage failures
      }
      setMemberships(makeDemoMemberships(role));
    },
    [],
  );

  const loadUserContext = useCallback(
    async (nextSession: Session | null, options?: { silent?: boolean }) => {
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      const isStale = () => seq !== requestSeqRef.current;

      if (!nextSession?.user && readDemoActiveStorage()) {
        activateDemoSession(demoRole);
        return;
      }

      setDemoSessionActive(false);
      setIsDemoSession(false);
      setSession(nextSession);
      if (!nextSession?.user) {
        clearUserState();
        setContextError(null);
        setContextStatus('ready');
        return;
      }

      const nextUserId = nextSession.user.id;
      const sameUser = currentUserIdRef.current === nextUserId;

      if (!sameUser) {
        currentUserIdRef.current = nextUserId;
        const cached = readCachedContext(nextUserId);
        if (cached) {
          lastGoodContextRef.current = { userId: nextUserId, ...cached };
          setProfile(cached.profile);
          setMemberships(cached.memberships);
          setPendingInvitations(cached.pendingInvitations);
          setDisabledMemberships(cached.disabledMemberships);
          setContextError(null);
          setContextStatus('ready');
        } else {
          lastGoodContextRef.current = null;
          setProfile(null);
          setMemberships([]);
          setPendingInvitations([]);
          setDisabledMemberships([]);
          setContextError(null);
          setContextStatus('loading');
        }
      } else if (!options?.silent && lastGoodContextRef.current?.userId !== nextUserId) {
        setContextError(null);
        setContextStatus('loading');
      }

      try {
        const nextContext = await fetchContextWithRetry(isStale);
        if (isStale()) {
          return;
        }
        applyContext(nextUserId, nextContext);
      } catch (error) {
        if (isStale()) {
          return;
        }
        const message = extractErrorMessage(error, 'Failed to load auth context');
        console.error('Failed to load auth context:', error);
        if (lastGoodContextRef.current?.userId === nextUserId) {
          // Keep the last known good context on transient/background errors so existing users are never sent to onboarding.
          setContextError(message);
          setContextStatus('ready');
        } else {
          setProfile(null);
          setMemberships([]);
          setPendingInvitations([]);
          setDisabledMemberships([]);
          setContextError(message);
          setContextStatus('error');
        }
      }
    },
    [activateDemoSession, applyContext, clearUserState, demoRole],
  );

  useEffect(() => {
    let mounted = true;
    hasBootstrappedRef.current = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) {
          void loadUserContext(data.session);
        }
      })
      .catch((error: unknown) => {
        if (mounted) {
          console.error('Failed to get auth session:', error);
          const message = extractErrorMessage(error, 'Failed to get auth session');
          setSession(null);
          clearUserState();
          setContextError(message);
          setContextStatus('error');
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) {
        return;
      }
      const nextUserId = nextSession?.user?.id ?? null;
      const sameUser = nextUserId !== null && nextUserId === currentUserIdRef.current;

      if (event === 'INITIAL_SESSION' && hasBootstrappedRef.current && sameUser) {
        setSession(nextSession);
        return;
      }

      if ((event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') && sameUser) {
        setSession(nextSession);
        void loadUserContext(nextSession, { silent: true });
        return;
      }

      if (event === 'SIGNED_OUT') {
        const prevUserId = currentUserIdRef.current;
        removeCachedContext(prevUserId);
        clearActiveOrgStorage();
        setSelectedOrgId(null);
        void loadUserContext(null);
        return;
      }

      if (event === 'SIGNED_IN' && sameUser && lastGoodContextRef.current?.userId === nextUserId) {
        setSession(nextSession);
        void loadUserContext(nextSession, { silent: true });
        return;
      }

      void loadUserContext(nextSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [clearUserState, loadUserContext]);

  const setActiveOrgId = useCallback((orgId: string) => {
    setSelectedOrgId(orgId);
    try {
      window.localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
    } catch {
      // Ignore storage failures
    }
  }, []);

  const refreshAuthContext = useCallback(async () => {
    try {
      const { data } = await supabase.auth.getSession();
      await loadUserContext(data.session, { silent: true });
    } catch (error) {
      console.error('Failed to refresh auth context:', error);
      const message = extractErrorMessage(error, 'Failed to refresh auth context');
      if (!lastGoodContextRef.current) {
        setContextError(message);
        setContextStatus('error');
      }
    }
  }, [loadUserContext]);

  const retryLoadContext = useCallback(async () => {
    setContextError(null);
    if (!lastGoodContextRef.current) {
      setContextStatus('loading');
    }
    try {
      const { data } = await supabase.auth.getSession();
      await loadUserContext(data.session);
    } catch (error) {
      console.error('Failed to retry auth session:', error);
      const message = extractErrorMessage(error, 'Failed to get auth session');
      setSession(null);
      clearUserState();
      setContextError(message);
      setContextStatus('error');
    }
  }, [clearUserState, loadUserContext]);

  const signOut = useCallback(async () => {
    const prevUserId = currentUserIdRef.current;
    const wasDemo = isDemoSession;
    try {
      if (!wasDemo) {
        await authSignOut();
      }
    } finally {
      requestSeqRef.current += 1;
      setDemoSessionActive(false);
      setIsDemoSession(false);
      writeDemoActiveStorage(false);
      setSession(null);
      clearUserState();
      setSelectedOrgId(null);
      setContextError(null);
      setContextStatus('ready');
      removeCachedContext(prevUserId);
      clearActiveOrgStorage();
    }
  }, [clearUserState, isDemoSession]);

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
      pendingInvitations,
      disabledMemberships,
      activeOrg: activeMembership?.organization ?? null,
      activeRole: activeMembership?.role ?? null,
      contextStatus,
      contextError,
      authCallbackErrorKey,
      clearAuthCallbackError,
      setActiveOrgId,
      refreshAuthContext,
      retryLoadContext,
      signOut,
      isDemoSession,
      signInDemo,
      setDemoRole,
    }),
    [
      session,
      profile,
      memberships,
      pendingInvitations,
      disabledMemberships,
      activeMembership,
      contextStatus,
      contextError,
      authCallbackErrorKey,
      clearAuthCallbackError,
      setActiveOrgId,
      refreshAuthContext,
      retryLoadContext,
      signOut,
      isDemoSession,
      signInDemo,
      setDemoRole,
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
