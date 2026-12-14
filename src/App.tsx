import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Camera,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  createServiceOrder,
  createSparePartRequest,
  deleteServiceOrder,
  deleteSparePartRequest,
  fetchServicePhoto,
  seedSampleRecords,
  updateServiceOrder,
  updateSparePartRequest,
} from './lib/warehouseApi';
import {
  ServiceOrder,
  ServiceOrderInput,
  SparePartInput,
  SparePartRequest,
  TERMINAL_SERVICE_STATUSES,
  TERMINAL_SPARE_PART_STATUSES,
} from './types';
import { SparePartModal } from './components/SparePartModal';
import { ServiceOrderModal } from './components/ServiceOrderModal';
import { PhotoLightboxModal } from './components/PhotoLightboxModal';

type SectionTab = 'refacciones' | 'servicios' | 'proveedores';
type SpareFilter = 'todas' | 'activas' | 'con_orden' | 'entregadas';
type ServiceFilter = 'todas' | 'abiertas' | 'proceso' | 'cerradas';
type ServiceViewMode = 'tabla' | 'tarjetas';

function spareStatusClass(estatus: SparePartRequest['estatus']): string {
  switch (estatus) {
    case 'Entregada':
      return 'text-emerald-700 font-semibold';
    case 'Con Orden':
    case 'En Tránsito':
      return 'text-blue-700 font-semibold';
    case 'Cotizando':
      return 'text-amber-700 font-semibold';
    case 'Cancelada':
      return 'text-rose-700 font-semibold';
    default:
      return 'text-amber-700 font-semibold';
  }
}

function serviceStatusClass(estatus: ServiceOrder['estatus']): string {
  switch (estatus) {
    case 'Cerrada':
      return 'text-emerald-700 font-semibold';
    case 'En Proceso':
      return 'text-blue-700 font-semibold';
    case 'No Realizada':
      return 'text-rose-700 font-semibold';
    default:
      return 'text-amber-700 font-semibold';
  }
}

function categoryClass(cat: ServiceOrder['categoria']): string {
  switch (cat) {
    case 'Roja':
      return 'text-rose-700 font-medium';
    case 'Amarilla':
      return 'text-amber-700 font-medium';
    default:
      return 'text-slate-600 font-medium';
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<SectionTab>('refacciones');
  const [spareParts, setSpareParts] = useState<SparePartRequest[]>([]);
  const [services, setServices] = useState<ServiceOrder[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [photoMap, setPhotoMap] = useState<Record<string, string>>({});

  // Filters & search
  const [searchText, setSearchText] = useState('');
  const [spareFilter, setSpareFilter] = useState<SpareFilter>('todas');
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>('todas');
  const [serviceView, setServiceView] = useState<ServiceViewMode>('tabla');
  const [selectedProvider, setSelectedProvider] = useState<string>('');

  // Modals
  const [spareModalOpen, setSpareModalOpen] = useState(false);
  const [editingSpare, setEditingSpare] = useState<SparePartRequest | null>(null);

  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceOrder | null>(null);

  const [lightboxService, setLightboxService] = useState<ServiceOrder | null>(null);

  // Confirm delete inline state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setSpareParts([]);
        setServices([]);
        setLoadingData(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingData(true);

    let sparesLoaded = false;
    let servicesLoaded = false;
    const checkDone = () => {
      if (sparesLoaded && servicesLoaded) {
        setLoadingData(false);
      }
    };

    const spareQuery = query(
      collection(db, 'sparePartsRequests'),
      where('ownerId', '==', uid),
      limit(100)
    );

    const unsubSpares = onSnapshot(
      spareQuery,
      (snapshot) => {
        const list: SparePartRequest[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SparePartRequest, 'id'>),
        }));
        list.sort((a, b) =>
          (b.fechaSolicitud || '').localeCompare(a.fechaSolicitud || '')
        );
        setSpareParts(list);
        sparesLoaded = true;
        checkDone();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'sparePartsRequests');
      }
    );

    const serviceQuery = query(
      collection(db, 'serviceOrders'),
      where('ownerId', '==', uid),
      limit(100)
    );

    const unsubServices = onSnapshot(
      serviceQuery,
      (snapshot) => {
        const list: ServiceOrder[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ServiceOrder, 'id'>),
        }));
        list.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
        setServices(list);
        servicesLoaded = true;
        checkDone();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'serviceOrders');
      }
    );

    return () => {
      unsubSpares();
      unsubServices();
    };
  }, [authReady, uid]);

  // Fetch missing service photos lazily and cache them
  useEffect(() => {
    if (!authReady || !uid) return;
    const missingIds = services
      .map((s) => s.photoId)
      .filter((id) => Boolean(id) && !photoMap[id]);

    if (missingIds.length === 0) return;

    let cancelled = false;
    (async () => {
      for (const pid of missingIds) {
        try {
          const url = await fetchServicePhoto(pid);
          if (!cancelled && url) {
            setPhotoMap((prev) => ({ ...prev, [pid]: url }));
          }
        } catch {
          // Handled cleanly if deleted or missing
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [services, photoMap, authReady, uid]);

  const knownSpareProviders = useMemo(() => {
    const set = new Set<string>();
    spareParts.forEach((p) => {
      if (p.proveedor) set.add(p.proveedor);
    });
    return Array.from(set).sort();
  }, [spareParts]);

  const knownServiceProviders = useMemo(() => {
    const set = new Set<string>();
    services.forEach((s) => {
      if (s.proveedor) set.add(s.proveedor);
    });
    return Array.from(set).sort();
  }, [services]);

  const allProviders = useMemo(() => {
    const set = new Set<string>([...knownSpareProviders, ...knownServiceProviders]);
    return Array.from(set).sort();
  }, [knownSpareProviders, knownServiceProviders]);

  useEffect(() => {
    if (allProviders.length > 0 && !allProviders.includes(selectedProvider)) {
      setSelectedProvider(allProviders[0]);
    }
  }, [allProviders, selectedProvider]);

  const filteredSpareParts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return spareParts.filter((item) => {
      if (spareFilter === 'activas') {
        if (item.estatus !== 'Pendiente' && item.estatus !== 'Cotizando') return false;
      } else if (spareFilter === 'con_orden') {
        if (item.estatus !== 'Con Orden' && item.estatus !== 'En Tránsito') return false;
      } else if (spareFilter === 'entregadas') {
        if (item.estatus !== 'Entregada') return false;
      }

      if (!q) return true;
      return (
        item.alcance.toLowerCase().includes(q) ||
        item.requisicion.toLowerCase().includes(q) ||
        item.proveedor.toLowerCase().includes(q) ||
        item.numeroOrden.toLowerCase().includes(q) ||
        item.descripcion.toLowerCase().includes(q)
      );
    });
  }, [spareParts, spareFilter, searchText]);

  const filteredServices = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return services.filter((item) => {
      if (serviceFilter === 'abiertas') {
        if (item.estatus !== 'Abierta') return false;
      } else if (serviceFilter === 'proceso') {
        if (item.estatus !== 'En Proceso') return false;
      } else if (serviceFilter === 'cerradas') {
        if (item.estatus !== 'Cerrada' && item.estatus !== 'No Realizada') return false;
      }

      if (!q) return true;
      return (
        item.numeroTarjeta.toLowerCase().includes(q) ||
        item.otSap.toLowerCase().includes(q) ||
        item.maquina.toLowerCase().includes(q) ||
        item.actividad.toLowerCase().includes(q) ||
        item.proveedor.toLowerCase().includes(q) ||
        item.requisicion.toLowerCase().includes(q) ||
        item.numeroOrden.toLowerCase().includes(q)
      );
    });
  }, [services, serviceFilter, searchText]);

  const spareMetrics = useMemo(() => {
    const pendientes = spareParts.filter(
      (i) => i.estatus === 'Pendiente' || i.estatus === 'Cotizando'
    ).length;
    const conOrden = spareParts.filter(
      (i) => i.estatus === 'Con Orden' || i.estatus === 'En Tránsito'
    ).length;
    const entregadas = spareParts.filter((i) => i.estatus === 'Entregada').length;
    return {
      total: spareParts.length,
      pendientes,
      conOrden,
      entregadas,
    };
  }, [spareParts]);

  const serviceMetrics = useMemo(() => {
    const abiertas = services.filter((i) => i.estatus === 'Abierta').length;
    const proceso = services.filter((i) => i.estatus === 'En Proceso').length;
    const cerradas = services.filter((i) => i.estatus === 'Cerrada').length;
    return {
      total: services.length,
      abiertas,
      proceso,
      cerradas,
    };
  }, [services]);

  async function handleSignIn() {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'No se pudo iniciar sesión.'
      );
    }
  }

  async function handleSaveSpare(input: SparePartInput) {
    if (editingSpare) {
      await updateSparePartRequest(editingSpare.id, input);
    } else {
      await createSparePartRequest(input);
    }
  }

  async function handleSaveService(input: ServiceOrderInput) {
    if (editingService) {
      const res = await updateServiceOrder(editingService, input);
      if (input.photoDataUrl && res.photoId) {
        setPhotoMap((prev) => ({ ...prev, [res.photoId]: input.photoDataUrl! }));
      }
    } else {
      const res = await createServiceOrder(input);
      if (input.photoDataUrl && res.photoId) {
        setPhotoMap((prev) => ({ ...prev, [res.photoId]: input.photoDataUrl! }));
      }
    }
  }

  async function handleLoadSampleData() {
    setSeeding(true);
    try {
      await seedSampleRecords();
    } finally {
      setSeeding(false);
    }
  }

  function openNewAction() {
    if (activeTab === 'servicios') {
      setEditingService(null);
      setServiceModalOpen(true);
    } else {
      setEditingSpare(null);
      setSpareModalOpen(true);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Cargando aplicación...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-8">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Almacén de Refacciones y Servicios
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            Registra y consulta solicitudes de refacciones por alcance y requisición, y lleva el seguimiento de servicios con proveedores y fotografías del área.
          </p>

          {authError && (
            <div className="mt-4 px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-700">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            className="mt-6 w-full px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors"
          >
            Continuar con Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('refacciones')}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
          >
            Almacén Refacciones
          </button>

          <nav
            aria-label="Secciones principales"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('refacciones')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'refacciones'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Refacciones
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('servicios')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'servicios'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Servicios
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('proveedores')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'proveedores'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Por Proveedor
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={openNewAction}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {activeTab === 'servicios' ? 'Nuevo Servicio' : 'Nueva Solicitud'}
            </button>
          </div>
        </div>

        {/* Mobile navigation strip */}
        <div className="md:hidden border-t border-slate-100 px-4 flex items-center gap-6 text-sm font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('refacciones')}
            className={`py-2.5 border-b-2 whitespace-nowrap shrink-0 ${
              activeTab === 'refacciones'
                ? 'border-blue-700 text-slate-900'
                : 'border-transparent text-slate-600'
            }`}
          >
            Refacciones
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('servicios')}
            className={`py-2.5 border-b-2 whitespace-nowrap shrink-0 ${
              activeTab === 'servicios'
                ? 'border-blue-700 text-slate-900'
                : 'border-transparent text-slate-600'
            }`}
          >
            Servicios
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('proveedores')}
            className={`py-2.5 border-b-2 whitespace-nowrap shrink-0 ${
              activeTab === 'proveedores'
                ? 'border-blue-700 text-slate-900'
                : 'border-transparent text-slate-600'
            }`}
          >
            Por Proveedor
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* REFACCIONES VIEW */}
        {activeTab === 'refacciones' && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Solicitudes de Refacciones
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Control por número de alcance, requisición, proveedor y estatus de orden.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingService(null);
                    setServiceModalOpen(true);
                  }}
                  className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  + Cargar Servicio
                </button>
              </div>
            </div>

            {/* Flat 4-column summary strip */}
            <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="px-5 py-3.5">
                <div className="text-xs text-slate-500">Total solicitudes</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {spareMetrics.total}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-xs text-slate-500">Pendientes / Cotizando</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                  {spareMetrics.pendientes}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-xs text-slate-500">Con orden / En tránsito</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-0.5">
                  {spareMetrics.conOrden}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-xs text-slate-500">Entregadas</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                  {spareMetrics.entregadas}
                </div>
              </div>
            </div>

            {/* Search & filter toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Buscar alcance, requisición, proveedor u orden..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'todas', label: 'Todas' },
                    { id: 'activas', label: 'Pendientes' },
                    { id: 'con_orden', label: 'Con Orden' },
                    { id: 'entregadas', label: 'Entregadas' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSpareFilter(f.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      spareFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Data Table / States */}
            {loadingData ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
                {[1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="h-10 bg-slate-100 rounded animate-pulse"
                  />
                ))}
              </div>
            ) : spareParts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
                <h3 className="text-base font-semibold text-slate-900">
                  Aún no hay solicitudes de refacciones
                </h3>
                <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
                  Carga tu primera solicitud indicando el número de alcance, requisición, proveedor y fecha, o carga datos de ejemplo para probar.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSpare(null);
                      setSpareModalOpen(true);
                    }}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
                  >
                    Cargar primera solicitud
                  </button>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleLoadSampleData}
                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                  >
                    {seeding ? 'Cargando ejemplos...' : 'Cargar datos de ejemplo'}
                  </button>
                </div>
              </div>
            ) : filteredSpareParts.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-600">
                No se encontraron solicitudes que coincidan con tu búsqueda o filtro.
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4 whitespace-nowrap">Alcance</th>
                        <th className="py-3 px-4 whitespace-nowrap">Requisición</th>
                        <th className="py-3 px-4 whitespace-nowrap">Proveedor</th>
                        <th className="py-3 px-4">Refacción / Descripción</th>
                        <th className="py-3 px-4 whitespace-nowrap">Fecha</th>
                        <th className="py-3 px-4 whitespace-nowrap">Estatus</th>
                        <th className="py-3 px-4 whitespace-nowrap">No. Orden</th>
                        <th className="py-3 px-4 whitespace-nowrap">Tiempo entrega</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredSpareParts.map((item) => {
                        const locked = TERMINAL_SPARE_PART_STATUSES.includes(
                          item.estatus
                        );
                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50/80 transition-colors"
                          >
                            <td className="py-3 px-4 font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                              {item.alcance}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                              {item.requisicion}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                              {item.proveedor}
                            </td>
                            <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                              {item.descripcion || '—'}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {item.fechaSolicitud}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={spareStatusClass(item.estatus)}>
                                {item.estatus}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                              {item.numeroOrden || '—'}
                            </td>
                            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                              {item.tiempoEntrega || '—'}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {confirmDeleteId === item.id ? (
                                <span className="inline-flex items-center gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteSparePartRequest(item.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="font-semibold text-rose-700 hover:underline"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-slate-500 hover:text-slate-800"
                                  >
                                    No
                                  </button>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSpare(item);
                                      setSpareModalOpen(true);
                                    }}
                                    title={locked ? 'Ver detalle' : 'Editar solicitud'}
                                    className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    title="Eliminar solicitud"
                                    className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* SERVICIOS CON PROVEEDORES VIEW */}
        {activeTab === 'servicios' && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Servicios con Proveedores
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Tarjetas de trabajo, OT SAP, máquina, línea y fotografía del área donde se realizará el servicio.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setServiceView('tabla')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    serviceView === 'tabla'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Vista Tabla
                </button>
                <button
                  type="button"
                  onClick={() => setServiceView('tarjetas')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    serviceView === 'tarjetas'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tarjetas con Foto
                </button>
              </div>
            </div>

            {/* Flat 4-column summary strip */}
            <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="px-5 py-3.5">
                <div className="text-xs text-slate-500">Total servicios</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {serviceMetrics.total}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-xs text-slate-500">Abiertas</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                  {serviceMetrics.abiertas}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-xs text-slate-500">En proceso</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-0.5">
                  {serviceMetrics.proceso}
                </div>
              </div>
              <div className="px-5 py-3.5">
                <div className="text-xs text-slate-500">Cerradas</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                  {serviceMetrics.cerradas}
                </div>
              </div>
            </div>

            {/* Search & filter toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Buscar tarjeta, OT SAP, máquina, proveedor o actividad..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'todas', label: 'Todas' },
                    { id: 'abiertas', label: 'Abiertas' },
                    { id: 'proceso', label: 'En Proceso' },
                    { id: 'cerradas', label: 'Cerradas' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setServiceFilter(f.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      serviceFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingData ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
                {[1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="h-12 bg-slate-100 rounded animate-pulse"
                  />
                ))}
              </div>
            ) : services.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
                <h3 className="text-base font-semibold text-slate-900">
                  Aún no hay servicios registrados
                </h3>
                <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
                  Registra una tarjeta u OT SAP con su máquina, línea, proveedor y fotografía del equipo, o carga ejemplos iniciales.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingService(null);
                      setServiceModalOpen(true);
                    }}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
                  >
                    Cargar primer servicio
                  </button>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleLoadSampleData}
                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                  >
                    {seeding ? 'Cargando ejemplos...' : 'Cargar datos de ejemplo'}
                  </button>
                </div>
              </div>
            ) : filteredServices.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-600">
                No se encontraron servicios que coincidan con tu búsqueda o filtro.
              </div>
            ) : serviceView === 'tabla' ? (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4 whitespace-nowrap">Foto</th>
                        <th className="py-3 px-4 whitespace-nowrap">Tarjeta / OT SAP</th>
                        <th className="py-3 px-4 whitespace-nowrap">Máquina / Línea</th>
                        <th className="py-3 px-4">Actividad</th>
                        <th className="py-3 px-4 whitespace-nowrap">Entregada a</th>
                        <th className="py-3 px-4 whitespace-nowrap">Tipo / Cat.</th>
                        <th className="py-3 px-4 whitespace-nowrap">Fecha</th>
                        <th className="py-3 px-4 whitespace-nowrap">Estatus</th>
                        <th className="py-3 px-4 whitespace-nowrap">Req. / Orden</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredServices.map((item) => {
                        const thumb = item.photoId ? photoMap[item.photoId] : null;
                        const locked = TERMINAL_SERVICE_STATUSES.includes(item.estatus);
                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50/80 transition-colors align-middle"
                          >
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              {thumb ? (
                                <button
                                  type="button"
                                  onClick={() => setLightboxService(item)}
                                  className="block w-14 h-10 rounded border border-slate-200 overflow-hidden bg-slate-100 hover:ring-2 hover:ring-blue-600 transition-all"
                                  title="Ampliar fotografía"
                                >
                                  <img
                                    src={thumb}
                                    alt={`Foto ${item.maquina}`}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ) : item.photoId ? (
                                <div className="w-14 h-10 rounded border border-slate-200 bg-slate-100 animate-pulse" />
                              ) : (
                                <span className="inline-flex items-center justify-center w-14 h-10 rounded border border-slate-200 bg-slate-50 text-slate-400">
                                  <ImageIcon className="w-4 h-4" />
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <div className="font-mono tabular-nums font-medium text-slate-900">
                                {item.numeroTarjeta || '—'}
                              </div>
                              {item.otSap && (
                                <div className="text-xs font-mono tabular-nums text-blue-700">
                                  OT {item.otSap}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <div className="font-medium text-slate-900">
                                {item.maquina}
                              </div>
                              {item.linea && (
                                <div className="text-xs text-slate-500">
                                  Línea {item.linea}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 max-w-xs">
                              <div className="text-slate-800 line-clamp-2">
                                {item.actividad}
                              </div>
                              {item.comentarios && (
                                <div className="text-xs text-slate-500 truncate mt-0.5">
                                  {item.comentarios}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                              {item.proveedor}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap text-xs">
                              <span className="text-slate-700">{item.tipo}</span>
                              <span className="mx-1 text-slate-400">·</span>
                              <span className={categoryClass(item.categoria)}>
                                {item.categoria}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {item.fecha}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <span className={serviceStatusClass(item.estatus)}>
                                {item.estatus}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                              <div>{item.requisicion || '—'}</div>
                              {item.numeroOrden && (
                                <div className="text-slate-500">{item.numeroOrden}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              {confirmDeleteId === item.id ? (
                                <span className="inline-flex items-center gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteServiceOrder(item);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="font-semibold text-rose-700 hover:underline"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-slate-500 hover:text-slate-800"
                                  >
                                    No
                                  </button>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingService(item);
                                      setServiceModalOpen(true);
                                    }}
                                    title={locked ? 'Ver detalle' : 'Editar servicio'}
                                    className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    title="Eliminar servicio"
                                    className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* Tarjetas con Foto view */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredServices.map((item) => {
                  const thumb = item.photoId ? photoMap[item.photoId] : null;
                  return (
                    <article
                      key={item.id}
                      className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col"
                    >
                      {thumb ? (
                        <button
                          type="button"
                          onClick={() => setLightboxService(item)}
                          className="relative h-44 w-full bg-slate-900 overflow-hidden group text-left"
                        >
                          <img
                            src={thumb}
                            alt={`Área de servicio ${item.maquina}`}
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                          />
                          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 to-transparent flex items-end px-3.5 pb-2">
                            <span className="text-xs font-medium text-white">
                              Tocar para ampliar foto
                            </span>
                          </div>
                        </button>
                      ) : (
                        <div className="h-44 w-full bg-slate-100 border-b border-slate-200 flex flex-col items-center justify-center text-slate-400 text-xs gap-1.5">
                          <Camera className="w-6 h-6" />
                          <span>Sin fotografía adjunta</span>
                        </div>
                      )}

                      <div className="p-4 flex-1 flex flex-col">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">
                            {item.numeroTarjeta || 'Sin tarjeta'}
                            {item.otSap ? ` · OT ${item.otSap}` : ''}
                          </span>
                          <span className={serviceStatusClass(item.estatus)}>
                            {item.estatus}
                          </span>
                        </div>

                        <h3 className="mt-1.5 text-base font-semibold text-slate-900">
                          {item.maquina}
                          {item.linea ? ` · Línea ${item.linea}` : ''}
                        </h3>

                        <p className="mt-1 text-sm text-slate-700 flex-1">
                          {item.actividad}
                        </p>

                        <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                          <div className="flex justify-between">
                            <span>Proveedor:</span>
                            <span className="font-medium text-slate-900">
                              {item.proveedor}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Tipo / Categoría:</span>
                            <span>
                              {item.tipo} ·{' '}
                              <span className={categoryClass(item.categoria)}>
                                {item.categoria}
                              </span>
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Fecha:</span>
                            <span className="font-mono tabular-nums">
                              {item.fecha}
                            </span>
                          </div>
                          {(item.requisicion || item.numeroOrden) && (
                            <div className="flex justify-between">
                              <span>Req. / Orden:</span>
                              <span className="font-mono tabular-nums">
                                {item.requisicion || '—'}
                                {item.numeroOrden ? ` / ${item.numeroOrden}` : ''}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingService(item);
                              setServiceModalOpen(true);
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                          >
                            Editar / Ver
                          </button>
                          {confirmDeleteId === item.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteServiceOrder(item);
                                setConfirmDeleteId(null);
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 rounded-md hover:bg-rose-700"
                            >
                              Confirmar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50"
                            >
                              Eliminar
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* POR PROVEEDOR VIEW */}
        {activeTab === 'proveedores' && (
          <>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                Vista por Proveedor
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                Consulta todas las refacciones y servicios asignados a un proveedor específico.
              </p>
            </div>

            {allProviders.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-600">
                Registra primero una solicitud de refacción o un servicio para ver los registros agrupados por proveedor.
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {allProviders.map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => setSelectedProvider(prov)}
                      className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        selectedProvider === prov
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {prov}
                    </button>
                  ))}
                </div>

                {/* Servicios del proveedor */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-900">
                      Servicios asignados a {selectedProvider}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingService(null);
                        setServiceModalOpen(true);
                      }}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      + Nuevo servicio
                    </button>
                  </div>
                  {services.filter((s) => s.proveedor === selectedProvider)
                    .length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-500">
                      Sin servicios registrados para {selectedProvider}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {services
                        .filter((s) => s.proveedor === selectedProvider)
                        .map((item) => {
                          const thumb = item.photoId
                            ? photoMap[item.photoId]
                            : null;
                          return (
                            <div
                              key={item.id}
                              className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col"
                            >
                              {thumb && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxService(item)}
                                  className="h-40 w-full bg-slate-900 overflow-hidden"
                                >
                                  <img
                                    src={thumb}
                                    alt={item.maquina}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              )}
                              <div className="p-4 space-y-1.5 flex-1">
                                <div className="flex items-center justify-between text-xs text-slate-500">
                                  <span className="font-mono tabular-nums">
                                    {item.numeroTarjeta || 'Sin tarjeta'}
                                    {item.otSap ? ` · OT ${item.otSap}` : ''}
                                  </span>
                                  <span className={serviceStatusClass(item.estatus)}>
                                    {item.estatus}
                                  </span>
                                </div>
                                <div className="font-semibold text-slate-900">
                                  {item.maquina}
                                  {item.linea ? ` · Línea ${item.linea}` : ''}
                                </div>
                                <div className="text-sm text-slate-700">
                                  {item.actividad}
                                </div>
                                <div className="pt-2 text-xs text-slate-500 flex justify-between">
                                  <span className="font-mono tabular-nums">
                                    {item.fecha}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingService(item);
                                      setServiceModalOpen(true);
                                    }}
                                    className="text-blue-700 font-medium hover:underline"
                                  >
                                    Editar
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </section>

                {/* Refacciones del proveedor */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-900">
                      Refacciones solicitadas a {selectedProvider}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSpare(null);
                        setSpareModalOpen(true);
                      }}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      + Nueva solicitud
                    </button>
                  </div>
                  {spareParts.filter((p) => p.proveedor === selectedProvider)
                    .length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-500">
                      Sin solicitudes de refacciones para {selectedProvider}.
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                              <th className="py-2.5 px-4">Alcance</th>
                              <th className="py-2.5 px-4">Requisición</th>
                              <th className="py-2.5 px-4">Descripción</th>
                              <th className="py-2.5 px-4">Fecha</th>
                              <th className="py-2.5 px-4">Estatus</th>
                              <th className="py-2.5 px-4">No. Orden</th>
                              <th className="py-2.5 px-4">Entrega</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {spareParts
                              .filter((p) => p.proveedor === selectedProvider)
                              .map((item) => (
                                <tr
                                  key={item.id}
                                  onClick={() => {
                                    setEditingSpare(item);
                                    setSpareModalOpen(true);
                                  }}
                                  className="hover:bg-slate-50 cursor-pointer"
                                >
                                  <td className="py-2.5 px-4 font-mono tabular-nums font-medium">
                                    {item.alcance}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono tabular-nums">
                                    {item.requisicion}
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-600">
                                    {item.descripcion || '—'}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                                    {item.fechaSolicitud}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <span className={spareStatusClass(item.estatus)}>
                                      {item.estatus}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 font-mono tabular-nums">
                                    {item.numeroOrden || '—'}
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-700">
                                    {item.tiempoEntrega || '—'}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>{user.email}</span>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="text-slate-600 hover:text-slate-900 font-medium hover:underline"
          >
            Cerrar sesión
          </button>
        </div>
      </footer>

      <SparePartModal
        open={spareModalOpen}
        editing={editingSpare}
        knownProviders={knownSpareProviders}
        onClose={() => setSpareModalOpen(false)}
        onSave={handleSaveSpare}
      />

      <ServiceOrderModal
        open={serviceModalOpen}
        editing={editingService}
        existingPhotoUrl={
          editingService?.photoId
            ? photoMap[editingService.photoId] || null
            : null
        }
        knownProviders={knownServiceProviders}
        onClose={() => setServiceModalOpen(false)}
        onSave={handleSaveService}
      />

      <PhotoLightboxModal
        service={lightboxService}
        photoUrl={
          lightboxService?.photoId
            ? photoMap[lightboxService.photoId] || null
            : null
        }
        onClose={() => setLightboxService(null)}
      />
    </div>
  );
}
