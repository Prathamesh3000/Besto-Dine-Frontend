import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../Context/AuthContext';
import useSocketEvent from '../hooks/useSocketEvent';

/**
 * Keeps a signed-in staff user's operations profile current: when the
 * Super Admin changes how the restaurant runs, the server emits
 * `tenant:operations-updated` to the tenant's staff rooms and we refetch
 * /auth/me (which carries the resolved profile). Renders nothing.
 *
 * It also ends the session of a floor role that was switched OFF
 * (waiter / captain / chef):
 *   - the event names `rolesRemoved` → sign out at once (the server has
 *     already revoked that role's sessions);
 *   - or the refreshed profile says this user's role is off (missed event,
 *     reload, per-branch override) → sign out;
 *   - or the server answers 403 ROLE_NOT_IN_USE (utils/api.js fires
 *     `bd:role-not-in-use`) → refetch the profile, which lands in the case above.
 * The person sees why, instead of a dead page they have to sign out of.
 *
 * The payload may name a `branchId` (a per-branch override changed,
 * design §12.1). The refetch is right either way: /auth/me resolves the
 * profile for this user's effective branch.
 *
 * The listener only mounts for tenant staff — getSocket() opens a
 * connection, and visitors / customers must not get one from here.
 */
const FLOOR_ROLES = ['waiter', 'captain', 'chef'];
const ROLE_LABELS = { waiter: 'Waiter', captain: 'Captain', chef: 'Kitchen screen (chef)' };

function signOutRoleRemoved(role, logout) {
    toast.error(
        `Your ${ROLE_LABELS[role] || 'role'} access was switched off for this restaurant, so you have been signed out. Please contact your manager.`,
        { id: 'role-removed', duration: 9000 },
    );
    logout?.();
}

function Listener({ tenantId, role, roleOff, refreshUser, logout }) {
    useSocketEvent('tenant:operations-updated', (payload) => {
        if (payload?.restaurant && String(payload.restaurant) !== String(tenantId)) return;
        // Tenant-wide removal that names this user's role: leave now.
        if (!payload?.branchId && Array.isArray(payload?.rolesRemoved) && payload.rolesRemoved.includes(role)) {
            signOutRoleRemoved(role, logout);
            return;
        }
        refreshUser?.();
    });

    // The profile (any source) says this user's own role is off.
    useEffect(() => {
        if (roleOff) signOutRoleRemoved(role, logout);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [roleOff]);

    // The server refused a call with ROLE_NOT_IN_USE: re-read the profile.
    useEffect(() => {
        const onRefused = () => { refreshUser?.(); };
        window.addEventListener('bd:role-not-in-use', onRefused);
        return () => window.removeEventListener('bd:role-not-in-use', onRefused);
    }, [refreshUser]);

    return null;
}

export default function OperationsSync() {
    const { user, refreshUser, logout } = useAuth();
    const isTenantStaff = !!user?.tenant?._id && user.role !== 'customer' && user.role !== 'superadmin';
    if (!isTenantStaff) return null;
    const roleOff = FLOOR_ROLES.includes(user.role) && user.tenant?.operations?.roles?.[user.role] === false;
    return (
        <Listener
            tenantId={user.tenant._id}
            role={user.role}
            roleOff={roleOff}
            refreshUser={refreshUser}
            logout={logout}
        />
    );
}
