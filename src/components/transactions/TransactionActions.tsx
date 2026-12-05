import { createContext, useContext } from 'react';
import type { EditableTransaction } from './TransactionEditModal';

/**
 * Etapa 5 (#13): las pantallas que permiten editar movimientos (Egresos) lo ofrecen por contexto,
 * así las filas no necesitan recibir el callback por varias capas de componentes.
 */
export const TransactionActionsContext = createContext<((tx: EditableTransaction) => void) | null>(null);

export const useTransactionActions = () => useContext(TransactionActionsContext);
