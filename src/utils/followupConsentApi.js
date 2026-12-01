// Customer Follow-up consent calls (customer / counter side). Kept out of
// utils/api.js on purpose. All calls are _silent: callers own the UI.
import api from './api';

const OPTS = { _silent: true };

export const getConsentText = async () => (await api.get('/followup/consent-text', OPTS)).data;
export const getMyFollowup = async () => (await api.get('/followup/me', OPTS)).data;
export const updateMyFollowup = async (body) => (await api.put('/followup/me', body, OPTS)).data;
export const postExportAudit = async (body) => (await api.post('/followup/audit/export', body, OPTS)).data;
export const getMyOffers = async () => (await api.get('/followup/my-offers', OPTS)).data;
