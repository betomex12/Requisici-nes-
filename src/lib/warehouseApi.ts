import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { createSampleDiagramPhoto } from './imageUtils';
import {
  FIELD_LIMITS,
  ServiceOrder,
  ServiceOrderInput,
  ServiceStatus,
  SparePartInput,
  SparePartRequest,
  SparePartStatus,
} from '../types';

function clamp(val: string, max: number): string {
  return val.trim().slice(0, max);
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

export async function createSparePartRequest(input: SparePartInput): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Debes iniciar sesión primero.');

  const payload = {
    ownerId: uid,
    alcance: clamp(input.alcance, FIELD_LIMITS.alcanceMax),
    requisicion: clamp(input.requisicion, FIELD_LIMITS.requisicionMax),
    proveedor: clamp(input.proveedor, FIELD_LIMITS.proveedorMax),
    descripcion: clamp(input.descripcion, FIELD_LIMITS.descripcionMax),
    fechaSolicitud: normalizeDate(input.fechaSolicitud),
    estatus: input.estatus,
    numeroOrden: clamp(input.numeroOrden, FIELD_LIMITS.numeroOrdenMax),
    tiempoEntrega: clamp(input.tiempoEntrega, FIELD_LIMITS.tiempoEntregaMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, 'sparePartsRequests'), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'sparePartsRequests');
  }
}

export async function updateSparePartRequest(
  id: string,
  input: SparePartInput
): Promise<void> {
  const path = `sparePartsRequests/${id}`;
  try {
    await updateDoc(doc(db, 'sparePartsRequests', id), {
      alcance: clamp(input.alcance, FIELD_LIMITS.alcanceMax),
      requisicion: clamp(input.requisicion, FIELD_LIMITS.requisicionMax),
      proveedor: clamp(input.proveedor, FIELD_LIMITS.proveedorMax),
      descripcion: clamp(input.descripcion, FIELD_LIMITS.descripcionMax),
      fechaSolicitud: normalizeDate(input.fechaSolicitud),
      estatus: input.estatus,
      numeroOrden: clamp(input.numeroOrden, FIELD_LIMITS.numeroOrdenMax),
      tiempoEntrega: clamp(input.tiempoEntrega, FIELD_LIMITS.tiempoEntregaMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function quickUpdateSparePart(
  id: string,
  estatus: SparePartStatus,
  numeroOrden: string,
  tiempoEntrega: string
): Promise<void> {
  const path = `sparePartsRequests/${id}`;
  try {
    await updateDoc(doc(db, 'sparePartsRequests', id), {
      estatus,
      numeroOrden: clamp(numeroOrden, FIELD_LIMITS.numeroOrdenMax),
      tiempoEntrega: clamp(tiempoEntrega, FIELD_LIMITS.tiempoEntregaMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSparePartRequest(id: string): Promise<void> {
  const path = `sparePartsRequests/${id}`;
  try {
    await deleteDoc(doc(db, 'sparePartsRequests', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createServiceOrder(
  input: ServiceOrderInput
): Promise<{ serviceId: string; photoId: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Debes iniciar sesión primero.');

  const batch = writeBatch(db);
  const serviceRef = doc(collection(db, 'serviceOrders'));
  let photoId = '';

  if (input.photoDataUrl) {
    const photoRef = doc(collection(db, 'servicePhotos'));
    photoId = photoRef.id;
    batch.set(photoRef, {
      ownerId: uid,
      serviceId: serviceRef.id,
      dataUrl: input.photoDataUrl.slice(0, FIELD_LIMITS.photoDataUrlMax),
      createdAt: serverTimestamp(),
    });
  }

  batch.set(serviceRef, {
    ownerId: uid,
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
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { serviceId: serviceRef.id, photoId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'serviceOrders');
  }
}

export async function updateServiceOrder(
  existing: ServiceOrder,
  input: ServiceOrderInput
): Promise<{ photoId: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Debes iniciar sesión primero.');

  const batch = writeBatch(db);
  const serviceRef = doc(db, 'serviceOrders', existing.id);
  let nextPhotoId = existing.photoId;

  if (input.photoDataUrl) {
    const newPhotoRef = doc(collection(db, 'servicePhotos'));
    nextPhotoId = newPhotoRef.id;
    batch.set(newPhotoRef, {
      ownerId: uid,
      serviceId: existing.id,
      dataUrl: input.photoDataUrl.slice(0, FIELD_LIMITS.photoDataUrlMax),
      createdAt: serverTimestamp(),
    });
    if (existing.photoId) {
      batch.delete(doc(db, 'servicePhotos', existing.photoId));
    }
  } else if (input.removePhoto && existing.photoId) {
    batch.delete(doc(db, 'servicePhotos', existing.photoId));
    nextPhotoId = '';
  }

  batch.update(serviceRef, {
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
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { photoId: nextPhotoId };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceOrders/${existing.id}`);
  }
}

export async function quickUpdateServiceStatus(
  id: string,
  estatus: ServiceStatus,
  requisicion: string,
  numeroOrden: string,
  comentarios: string
): Promise<void> {
  const path = `serviceOrders/${id}`;
  try {
    await updateDoc(doc(db, 'serviceOrders', id), {
      estatus,
      requisicion: clamp(requisicion, FIELD_LIMITS.requisicionMax),
      numeroOrden: clamp(numeroOrden, FIELD_LIMITS.numeroOrdenMax),
      comentarios: clamp(comentarios, FIELD_LIMITS.comentariosMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteServiceOrder(service: ServiceOrder): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'serviceOrders', service.id));
  if (service.photoId) {
    batch.delete(doc(db, 'servicePhotos', service.photoId));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `serviceOrders/${service.id}`);
  }
}

export async function fetchServicePhoto(photoId: string): Promise<string | null> {
  if (!photoId) return null;
  const path = `servicePhotos/${photoId}`;
  try {
    const snap = await getDoc(doc(db, 'servicePhotos', photoId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return typeof data.dataUrl === 'string' ? data.dataUrl : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function seedSampleRecords(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Debes iniciar sesión primero.');

  const today = todayIsoDate();
  const batch = writeBatch(db);

  const sampleParts: Omit<SparePartRequest, 'id' | 'createdAt' | 'updatedAt'>[] = [
    {
      ownerId: uid,
      alcance: 'ALC-20126',
      requisicion: 'REQ-45812',
      proveedor: 'Festo Neumática',
      descripcion: 'Encoder incremental para entrada de etiquetadora L1',
      fechaSolicitud: today,
      estatus: 'Con Orden',
      numeroOrden: 'OC-780194',
      tiempoEntrega: '5 días hábiles',
    },
    {
      ownerId: uid,
      alcance: 'ALC-20969',
      requisicion: 'REQ-45890',
      proveedor: 'Rodamientos Industriales',
      descripcion: 'Juego de rodillos de carga para mesa de alimentación L2 y L3',
      fechaSolicitud: today,
      estatus: 'Pendiente',
      numeroOrden: '',
      tiempoEntrega: 'Por confirmar',
    },
    {
      ownerId: uid,
      alcance: 'ALC-21004',
      requisicion: 'REQ-45701',
      proveedor: 'Suministros Eléctricos Bajío',
      descripcion: 'Sensor óptico codificador Linx L2',
      fechaSolicitud: today,
      estatus: 'Entregada',
      numeroOrden: 'OC-779812',
      tiempoEntrega: 'Entregado',
    },
  ];

  for (const part of sampleParts) {
    const ref = doc(collection(db, 'sparePartsRequests'));
    batch.set(ref, {
      ...part,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const s1Ref = doc(collection(db, 'serviceOrders'));
  const p1Ref = doc(collection(db, 'servicePhotos'));
  const img1 = createSampleDiagramPhoto(
    'MESA ALIM - LÍNEA 1',
    'Unión de mesa a mesa (base transparente)',
    '#f59e0b'
  );
  if (img1) {
    batch.set(p1Ref, {
      ownerId: uid,
      serviceId: s1Ref.id,
      dataUrl: img1,
      createdAt: serverTimestamp(),
    });
  }
  batch.set(s1Ref, {
    ownerId: uid,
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
    photoId: img1 ? p1Ref.id : '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const s2Ref = doc(collection(db, 'serviceOrders'));
  const p2Ref = doc(collection(db, 'servicePhotos'));
  const img2 = createSampleDiagramPhoto(
    'PALETIZADOR DISPAC - LÍNEA 1',
    'Ajuste de pieza palpador',
    '#38bdf8'
  );
  if (img2) {
    batch.set(p2Ref, {
      ownerId: uid,
      serviceId: s2Ref.id,
      dataUrl: img2,
      createdAt: serverTimestamp(),
    });
  }
  batch.set(s2Ref, {
    ownerId: uid,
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
    photoId: img2 ? p2Ref.id : '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const s3Ref = doc(collection(db, 'serviceOrders'));
  batch.set(s3Ref, {
    ownerId: uid,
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
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedSampleRecords');
  }
}
