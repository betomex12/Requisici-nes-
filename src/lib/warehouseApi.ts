import { createSampleDiagramPhoto } from './imageUtils';
import {
  deleteFromStore,
  getAllFromStore,
  getByIdFromStore,
  putInStore,
  putManyInStores,
} from './localDb';
import {
  FIELD_LIMITS,
  ServiceOrder,
  ServiceOrderInput,
  ServicePhotoRecord,
  SparePartInput,
  SparePartRequest,
} from '../types';

function clamp(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeDate(val: string): string {
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return todayIsoDate();
}

export async function listSparePartRequests(): Promise<SparePartRequest[]> {
  const list = await getAllFromStore<SparePartRequest>('sparePartsRequests');
  return list.sort((a, b) =>
    (b.fechaSolicitud || '').localeCompare(a.fechaSolicitud || '') ||
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

export async function createSparePartRequest(input: SparePartInput): Promise<SparePartRequest> {
  const now = new Date().toISOString();
  const record: SparePartRequest = {
    id: generateId('ref'),
    alcance: clamp(input.alcance, FIELD_LIMITS.alcanceMax),
    requisicion: clamp(input.requisicion, FIELD_LIMITS.requisicionMax),
    proveedor: clamp(input.proveedor, FIELD_LIMITS.proveedorMax),
    descripcion: clamp(input.descripcion, FIELD_LIMITS.descripcionMax),
    fechaSolicitud: normalizeDate(input.fechaSolicitud),
    estatus: input.estatus,
    numeroOrden: clamp(input.numeroOrden, FIELD_LIMITS.numeroOrdenMax),
    tiempoEntrega: clamp(input.tiempoEntrega, FIELD_LIMITS.tiempoEntregaMax),
    createdAt: now,
    updatedAt: now,
  };
  await putInStore('sparePartsRequests', record);
  return record;
}

export async function updateSparePartRequest(
  existing: SparePartRequest,
  input: SparePartInput
): Promise<SparePartRequest> {
  const updated: SparePartRequest = {
    ...existing,
    alcance: clamp(input.alcance, FIELD_LIMITS.alcanceMax),
    requisicion: clamp(input.requisicion, FIELD_LIMITS.requisicionMax),
    proveedor: clamp(input.proveedor, FIELD_LIMITS.proveedorMax),
    descripcion: clamp(input.descripcion, FIELD_LIMITS.descripcionMax),
    fechaSolicitud: normalizeDate(input.fechaSolicitud),
    estatus: input.estatus,
    numeroOrden: clamp(input.numeroOrden, FIELD_LIMITS.numeroOrdenMax),
    tiempoEntrega: clamp(input.tiempoEntrega, FIELD_LIMITS.tiempoEntregaMax),
    updatedAt: new Date().toISOString(),
  };
  await putInStore('sparePartsRequests', updated);
  return updated;
}

export async function deleteSparePartRequest(id: string): Promise<void> {
  await deleteFromStore('sparePartsRequests', id);
}

export async function listServiceOrders(): Promise<ServiceOrder[]> {
  const list = await getAllFromStore<ServiceOrder>('serviceOrders');
  return list.sort((a, b) =>
    (b.fecha || '').localeCompare(a.fecha || '') ||
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

export async function createServiceOrder(
  input: ServiceOrderInput
): Promise<{ service: ServiceOrder; photoDataUrl: string | null }> {
  const now = new Date().toISOString();
  const serviceId = generateId('srv');
  let photoId = '';
  const ops: Parameters<typeof putManyInStores>[0] = [];

  if (input.photoDataUrl) {
    photoId = generateId('pho');
    const photoRecord: ServicePhotoRecord = {
      id: photoId,
      serviceId,
      dataUrl: input.photoDataUrl.slice(0, FIELD_LIMITS.photoDataUrlMax),
      createdAt: now,
    };
    ops.push({ storeName: 'servicePhotos', type: 'put', value: photoRecord });
  }

  const service: ServiceOrder = {
    id: serviceId,
    numeroTarjeta: clamp(input.numeroTarjeta, FIELD_LIMITS.numeroTarjetaMax),
    otSap: clamp(input.otSap, FIELD_LIMITS.otSapMax),
    maquina: clamp(input.maquina, FIELD_LIMITS.maquinaMax),
    linea: clamp(input.linea, FIELD_LIMITS.lineaMax),
    actividad: clamp(input.actividad, FIELD_LIMITS.actividadMax),
    proveedor: clamp(input.proveedor, FIELD_LIMITS.proveedorMax),
    tipo: input.tipo,
    categoria: input.categoria,
    fecha: normalizeDate(input.fecha),
    estatus: input.estatus,
    requisicion: clamp(input.requisicion, FIELD_LIMITS.requisicionMax),
    numeroOrden: clamp(input.numeroOrden, FIELD_LIMITS.numeroOrdenMax),
    comentarios: clamp(input.comentarios, FIELD_LIMITS.comentariosMax),
    photoId,
    createdAt: now,
    updatedAt: now,
  };

  ops.push({ storeName: 'serviceOrders', type: 'put', value: service });
  await putManyInStores(ops);

  return { service, photoDataUrl: input.photoDataUrl || null };
}

export async function updateServiceOrder(
  existing: ServiceOrder,
  input: ServiceOrderInput
): Promise<{ service: ServiceOrder; photoDataUrl: string | null }> {
  const now = new Date().toISOString();
  let nextPhotoId = existing.photoId;
  const ops: Parameters<typeof putManyInStores>[0] = [];

  if (input.photoDataUrl) {
    nextPhotoId = generateId('pho');
    const photoRecord: ServicePhotoRecord = {
      id: nextPhotoId,
      serviceId: existing.id,
      dataUrl: input.photoDataUrl.slice(0, FIELD_LIMITS.photoDataUrlMax),
      createdAt: now,
    };
    ops.push({ storeName: 'servicePhotos', type: 'put', value: photoRecord });
    if (existing.photoId) {
      ops.push({ storeName: 'servicePhotos', type: 'delete', id: existing.photoId });
    }
  } else if (input.removePhoto && existing.photoId) {
    ops.push({ storeName: 'servicePhotos', type: 'delete', id: existing.photoId });
    nextPhotoId = '';
  }

  const service: ServiceOrder = {
    ...existing,
    numeroTarjeta: clamp(input.numeroTarjeta, FIELD_LIMITS.numeroTarjetaMax),
    otSap: clamp(input.otSap, FIELD_LIMITS.otSapMax),
    maquina: clamp(input.maquina, FIELD_LIMITS.maquinaMax),
    linea: clamp(input.linea, FIELD_LIMITS.lineaMax),
    actividad: clamp(input.actividad, FIELD_LIMITS.actividadMax),
    proveedor: clamp(input.proveedor, FIELD_LIMITS.proveedorMax),
    tipo: input.tipo,
    categoria: input.categoria,
    fecha: normalizeDate(input.fecha),
    estatus: input.estatus,
    requisicion: clamp(input.requisicion, FIELD_LIMITS.requisicionMax),
    numeroOrden: clamp(input.numeroOrden, FIELD_LIMITS.numeroOrdenMax),
    comentarios: clamp(input.comentarios, FIELD_LIMITS.comentariosMax),
    photoId: nextPhotoId,
    updatedAt: now,
  };

  ops.push({ storeName: 'serviceOrders', type: 'put', value: service });
  await putManyInStores(ops);

  return {
    service,
    photoDataUrl: input.photoDataUrl || null,
  };
}

export async function deleteServiceOrder(service: ServiceOrder): Promise<void> {
  const ops: Parameters<typeof putManyInStores>[0] = [
    { storeName: 'serviceOrders', type: 'delete', id: service.id },
  ];
  if (service.photoId) {
    ops.push({ storeName: 'servicePhotos', type: 'delete', id: service.photoId });
  }
  await putManyInStores(ops);
}

export async function fetchServicePhoto(photoId: string): Promise<string | null> {
  if (!photoId) return null;
  const record = await getByIdFromStore<ServicePhotoRecord>('servicePhotos', photoId);
  return record?.dataUrl ?? null;
}

export async function seedSampleRecords(): Promise<void> {
  const today = todayIsoDate();
  const now = new Date().toISOString();
  const ops: Parameters<typeof putManyInStores>[0] = [];

  const sampleParts: SparePartRequest[] = [
    {
      id: generateId('ref'),
      alcance: 'ALC-20126',
      requisicion: 'REQ-45812',
      proveedor: 'Festo Neumática',
      descripcion: 'Encoder incremental para entrada de etiquetadora L1',
      fechaSolicitud: today,
      estatus: 'Con Orden',
      numeroOrden: 'OC-780194',
      tiempoEntrega: '5 días hábiles',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId('ref'),
      alcance: 'ALC-20969',
      requisicion: 'REQ-45890',
      proveedor: 'Rodamientos Industriales',
      descripcion: 'Juego de rodillos de carga para mesa de alimentación L2 y L3',
      fechaSolicitud: today,
      estatus: 'Pendiente',
      numeroOrden: '',
      tiempoEntrega: 'Por confirmar',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId('ref'),
      alcance: 'ALC-21004',
      requisicion: 'REQ-45701',
      proveedor: 'Suministros Eléctricos Bajío',
      descripcion: 'Sensor óptico codificador Linx L2',
      fechaSolicitud: today,
      estatus: 'Entregada',
      numeroOrden: 'OC-779812',
      tiempoEntrega: 'Entregado',
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const part of sampleParts) {
    ops.push({ storeName: 'sparePartsRequests', type: 'put', value: part });
  }

  const s1Id = generateId('srv');
  const p1Id = generateId('pho');
  const img1 = createSampleDiagramPhoto(
    'MESA ALIM - LÍNEA 1',
    'Unión de mesa a mesa (base transparente)',
    '#f59e0b'
  );
  if (img1) {
    ops.push({
      storeName: 'servicePhotos',
      type: 'put',
      value: { id: p1Id, serviceId: s1Id, dataUrl: img1, createdAt: now },
    });
  }
  ops.push({
    storeName: 'serviceOrders',
    type: 'put',
    value: {
      id: s1Id,
      numeroTarjeta: 'DFT-21459',
      otSap: '7973790',
      maquina: 'MESA ALIM',
      linea: '1',
      actividad: 'Unión de mesa a mesa (base transparente) interfiere paso de botella',
      proveedor: 'AARON',
      tipo: 'Mecánica',
      categoria: 'Roja',
      fecha: today,
      estatus: 'Abierta',
      requisicion: 'REQ-45901',
      numeroOrden: '',
      comentarios: 'Tomar medidas antes de paro de línea',
      photoId: img1 ? p1Id : '',
      createdAt: now,
      updatedAt: now,
    } satisfies ServiceOrder,
  });

  const s2Id = generateId('srv');
  const p2Id = generateId('pho');
  const img2 = createSampleDiagramPhoto(
    'PALETIZADOR DISPAC - LÍNEA 1',
    'Ajuste de pieza palpador',
    '#38bdf8'
  );
  if (img2) {
    ops.push({
      storeName: 'servicePhotos',
      type: 'put',
      value: { id: p2Id, serviceId: s2Id, dataUrl: img2, createdAt: now },
    });
  }
  ops.push({
    storeName: 'serviceOrders',
    type: 'put',
    value: {
      id: s2Id,
      numeroTarjeta: 'DFT-22502',
      otSap: '7974088',
      maquina: 'Paletizador Dispac',
      linea: '1',
      actividad: 'Pieza palpador línea 1 — ajuste y cambio de soporte',
      proveedor: 'AARON',
      tipo: 'Mecánica',
      categoria: 'Roja',
      fecha: today,
      estatus: 'En Proceso',
      requisicion: 'REQ-45918',
      numeroOrden: 'OC-780210',
      comentarios: 'Programado para domingo',
      photoId: img2 ? p2Id : '',
      createdAt: now,
      updatedAt: now,
    } satisfies ServiceOrder,
  });

  ops.push({
    storeName: 'serviceOrders',
    type: 'put',
    value: {
      id: generateId('srv'),
      numeroTarjeta: '20126',
      otSap: '7972811',
      maquina: 'CODIFICADOR',
      linea: '1',
      actividad: 'TR20126 Habilitar encoder entrada a etiquetadora',
      proveedor: 'DIMETAL',
      tipo: 'Eléctrica',
      categoria: 'Roja',
      fecha: today,
      estatus: 'Abierta',
      requisicion: '',
      numeroOrden: '',
      comentarios: 'Se entrega para PCM',
      photoId: '',
      createdAt: now,
      updatedAt: now,
    } satisfies ServiceOrder,
  });

  await putManyInStores(ops);
}

interface BackupPayload {
  version: number;
  exportedAt: string;
  sparePartsRequests: SparePartRequest[];
  serviceOrders: ServiceOrder[];
  servicePhotos: ServicePhotoRecord[];
}

export async function exportLocalBackup(): Promise<void> {
  const [sparePartsRequests, serviceOrders, servicePhotos] = await Promise.all([
    getAllFromStore<SparePartRequest>('sparePartsRequests'),
    getAllFromStore<ServiceOrder>('serviceOrders'),
    getAllFromStore<ServicePhotoRecord>('servicePhotos'),
  ]);

  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    sparePartsRequests,
    serviceOrders,
    servicePhotos,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `respaldo-almacen-${todayIsoDate()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function importLocalBackup(file: File): Promise<{
  partsCount: number;
  servicesCount: number;
}> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<BackupPayload>;

  if (
    !Array.isArray(parsed.sparePartsRequests) ||
    !Array.isArray(parsed.serviceOrders)
  ) {
    throw new Error('El archivo seleccionado no es un respaldo válido.');
  }

  const ops: Parameters<typeof putManyInStores>[0] = [];
  for (const part of parsed.sparePartsRequests) {
    if (part?.id) {
      ops.push({ storeName: 'sparePartsRequests', type: 'put', value: part });
    }
  }
  for (const srv of parsed.serviceOrders) {
    if (srv?.id) {
      ops.push({ storeName: 'serviceOrders', type: 'put', value: srv });
    }
  }
  if (Array.isArray(parsed.servicePhotos)) {
    for (const pho of parsed.servicePhotos) {
      if (pho?.id) {
        ops.push({ storeName: 'servicePhotos', type: 'put', value: pho });
      }
    }
  }

  if (ops.length > 0) {
    await putManyInStores(ops);
  }

  return {
    partsCount: parsed.sparePartsRequests.length,
    servicesCount: parsed.serviceOrders.length,
  };
}
