import { supabase } from '@/lib/supabase/client';
import type { AppRole, Database, MembershipStatus } from '@/lib/supabase/database.types';

export type OrganizationRow = Database['public']['Tables']['organizations']['Row'];
export type MembershipRow = Database['public']['Tables']['memberships']['Row'];

export interface UserMembershipWithOrg {
  id: string;
  organization_id: string;
  user_id: string;
  role: AppRole;
  status: MembershipStatus;
  organization: OrganizationRow | null;
}

export interface MyContextResponse {
  profile: Database['public']['Tables']['profiles']['Row'] | null;
  memberships: UserMembershipWithOrg[];
  pending_invitations: UserMembershipWithOrg[];
  disabled_memberships: UserMembershipWithOrg[];
}

export interface OrganizationMemberDetail {
  id: string;
  organization_id: string;
  user_id: string;
  role: AppRole;
  status: MembershipStatus;
  created_at: string;
  profile: {
    id: string;
    full_name: string;
    email: string;
  } | null;
}

export async function fetchMyContext(): Promise<MyContextResponse> {
  const { data, error } = await supabase.rpc('get_my_context');
  if (error) {
    throw error;
  }

  const raw = (data ?? {}) as Partial<MyContextResponse>;
  return {
    profile: raw.profile ?? null,
    memberships: Array.isArray(raw.memberships) ? raw.memberships : [],
    pending_invitations: Array.isArray(raw.pending_invitations) ? raw.pending_invitations : [],
    disabled_memberships: Array.isArray(raw.disabled_memberships) ? raw.disabled_memberships : [],
  };
}

export async function fetchMyMemberships(profileId: string): Promise<UserMembershipWithOrg[]> {
  const { data, error } = await supabase
    .from('memberships')
    .select('id, organization_id, user_id, role, status, organization:organizations(*)')
    .eq('user_id', profileId)
    .eq('status', 'active')
    .order('created_at', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as unknown as UserMembershipWithOrg[];
}

export async function createOrganization(name: string, code?: string): Promise<OrganizationRow> {
  const { data, error } = await supabase.rpc('create_organization', {
    p_name: name,
    p_code: code && code.trim() !== '' ? code.trim() : null,
  });

  if (error) {
    throw error;
  }
  return data;
}

export async function updateOrganization(orgId: string, name: string): Promise<OrganizationRow> {
  const { data, error } = await supabase.rpc('update_organization', {
    p_org_id: orgId,
    p_name: name,
  });

  if (error) {
    throw error;
  }
  return data;
}

export async function fetchOrganizationMembers(
  orgId: string,
  page: number,
  pageSize: number,
  search?: string,
): Promise<{ rows: OrganizationMemberDetail[]; total: number }> {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from('memberships')
    .select(
      'id, organization_id, user_id, role, status, created_at, profile:profiles(id, full_name, email)',
      { count: 'exact' },
    )
    .eq('organization_id', orgId)
    .order('created_at', { ascending: true })
    .range(from, to);

  if (error) {
    throw error;
  }

  let rows = (data ?? []) as unknown as OrganizationMemberDetail[];
  if (search && search.trim() !== '') {
    const q = search.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.profile?.full_name.toLowerCase().includes(q) ||
        r.profile?.email.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q),
    );
  }

  return { rows, total: count ?? rows.length };
}

export async function setMemberRole(
  orgId: string,
  targetUserId: string,
  role: AppRole,
): Promise<MembershipRow> {
  const { data, error } = await supabase.rpc('set_member_role', {
    p_org_id: orgId,
    p_target_user_id: targetUserId,
    p_role: role,
  });

  if (error) {
    throw error;
  }
  return data;
}

export async function setMemberStatus(
  orgId: string,
  targetUserId: string,
  status: MembershipStatus,
): Promise<MembershipRow> {
  const { data, error } = await supabase.rpc('set_member_status', {
    p_org_id: orgId,
    p_target_user_id: targetUserId,
    p_status: status,
  });

  if (error) {
    throw error;
  }
  return data;
}
