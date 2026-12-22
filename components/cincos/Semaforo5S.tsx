import React from 'react';
import { Semaforo5S } from '../../services/calificacion5S';
import { SemaforoChip } from '../mueble/SemaforoChip';

/** Chip del semáforo; gris cuando todavía no hay nada que medir. */
export const Semaforo5SChip: React.FC<{ semaforo: Semaforo5S | null; grande?: boolean }> = ({ semaforo, grande }) =>
  semaforo ? <SemaforoChip semaforo={semaforo} grande={grande} /> : (
    <span className="inline-flex rounded-full font-bold px-3 py-1 text-sm bg-fdn-surface-2 text-fdn-muted">Pendiente</span>
  );
