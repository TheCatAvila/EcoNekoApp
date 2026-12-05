import { request } from '../lib/apiClient';

/*
 * Cuenta del usuario (EcoNekoApi, UsersController):
 *   DELETE /Users/{id}  → elimina la cuenta y TODOS sus datos. Antes cancela el plan pagado en
 *                         Mercado Pago; si la pasarela falla responde 502 y no borra nada.
 */

export const deleteMyAccount = (userId: number) =>
  request<null>(`/Users/${userId}`, { method: 'DELETE', auth: true });
