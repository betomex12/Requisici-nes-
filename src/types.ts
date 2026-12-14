import type { Timestamp } from 'firebase/firestore';

export const SPARE_PART_STATUSES = [
  'Pendiente',
  'Cotizando',
  'Con Orden',
  'En Tránsito',
  'Entregada',
  'Cancelada',
] as const;

export type SparePartStatus = (typeof SPARE_PART_STATUSES)[number];

export const TERMINAL_SPARE_PART_STATUSES: readonly SparePartStatus[] = [
  'Entregada',
  'Cancelada',
];

export const SERVICE_TYPES = ['Mecánica', 'Eléctrica', 'General'] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SERVICE_CATEGORIES = ['Roja', 'Amarilla', 'Normal'] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const SERVICE_STATUSES = [
  'Abierta',
  'En Proceso',
  'Cerrada',
  'No Realizada',
] as const;

export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export const TERMINAL_SERVICE_STATUSES: readonly ServiceStatus[] = [
  'Cerrada',
  'No Realizada',
];

export const FIELD_LIMITS = {
  alcanceMax: 64,
  requisicionMax: 64,
  proveedorMax: 120,
  descripcionMax: 300,
  numeroOrdenMax: 64,
  tiempoEntregaMax: 80,
  numeroTarjetaMax: 64,
  otSapMax: 64,
  maquinaMax: 100,
  lineaMax: 32,
  actividadMax: 400,
  comentariosMax: 400,
  photoDataUrlMax: 250000,
} as const;

export interface SparePartRequest {
  id: string;
  ownerId: string;
  alcance: string;
  requisicion: string;
  proveedor: string;
  descripcion: string;
  fechaSolicitud: string;
  estatus: SparePartStatus;
  numeroOrden: string;
  tiempoEntrega: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SparePartInput {
  alcance: string;
  requisicion: string;
  proveedor: string;
  descripcion: string;
  fechaSolicitud: string;
  estatus: SparePartStatus;
  numeroOrden: string;
  tiempoEntrega: string;
}

export interface ServiceOrder {
  id: string;
  ownerId: string;
  numeroTarjeta: string;
  otSap: string;
  maquina: string;
  linea: string;
  actividad: string;
  proveedor: string;
  tipo: ServiceType;
  categoria: ServiceCategory;
  fecha: string;
  estatus: ServiceStatus;
  requisicion: string;
  numeroOrden: string;
  comentarios: string;
  photoId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ServiceOrderInput {
  numeroTarjeta: string;
  otSap: string;
  maquina: string;
  linea: string;
  actividad: string;
  proveedor: string;
  tipo: ServiceType;
  categoria: ServiceCategory;
  fecha: string;
  estatus: ServiceStatus;
  requisicion: string;
  numeroOrden: string;
  comentarios: string;
  photoDataUrl?: string | null;
  removePhoto?: boolean;
}
