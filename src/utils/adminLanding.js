// Where /admin lands for each kind of admin-area user.
//   owner (admin)                          -> Today (dashboard)
//   manager with oversight permissions      -> Today
//   counter-type manager (orders/payments   -> Orders, or Payments when the
//     but no staff/menu/CRM oversight)         account cannot take orders
// Pure so it can be unit tested; the redirect component only calls it.

const OVERSIGHT_PERMISSIONS = ['manageStaff', 'editMenu', 'crm', 'reservation', 'tables'];

export const ADMIN_TODAY_PATH = '/admin/dashboard';

export function adminLandingPath(user) {
    if (!user || user.role !== 'manager') return ADMIN_TODAY_PATH;
    const perms = user.permissions || {};
    if (OVERSIGHT_PERMISSIONS.some((k) => perms[k] === true)) return ADMIN_TODAY_PATH;
    if (perms.addOrders === true) return '/admin/orders';
    if (perms.viewPayments === true) return '/admin/payments';
    return ADMIN_TODAY_PATH;
}
