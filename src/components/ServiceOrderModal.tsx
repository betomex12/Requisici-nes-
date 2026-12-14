import { useEffect, useState } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  SERVICE_CATEGORIES,
  SERVICE_STATUSES,
  SERVICE_TYPES,
  ServiceCategory,
  ServiceOrder,
  ServiceOrderInput,
  ServiceStatus,
  ServiceType,
  TERMINAL_SERVICE_STATUSES,
} from '../types';
import { compressServicePhoto } from '../lib/imageUtils';
import { todayIsoDate } from '../lib/warehouseApi';

interface Props {
  open: boolean;
  editing: ServiceOrder | null;
  existingPhotoUrl: string | null;
  knownProviders: string[];
  onClose: () => void;
  onSave: (input: ServiceOrderInput) => Promise<void>;
}

export function ServiceOrderModal({
  open,
  editing,
  existingPhotoUrl,
  knownProviders,
  onClose,
  onSave,
}: Props) {
  const [numeroTarjeta, setNumeroTarjeta] = useState('');
  const [otSap, setOtSap] = useState('');
  const [maquina, setMaquina] = useState('');
  const [linea, setLinea] = useState('');
  const [actividad, setActividad] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [tipo, setTipo] = useState<ServiceType>('Mecánica');
  const [categoria, setCategoria] = useState<ServiceCategory>('Roja');
  const [fecha, setFecha] = useState(todayIsoDate());
  const [estatus, setEstatus] = useState<ServiceStatus>('Abierta');
  const [requisicion, setRequisicion] = useState('');
  const [numeroOrden, setNumeroOrden] = useState('');
  const [comentarios, setComentarios] = useState('');
  const [newPhotoDataUrl, setNewPhotoDataUrl] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isLocked =
    editing !== null && TERMINAL_SERVICE_STATUSES.includes(editing.estatus);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setNumeroTarjeta(editing.numeroTarjeta);
      setOtSap(editing.otSap);
      setMaquina(editing.maquina);
      setLinea(editing.linea);
      setActividad(editing.actividad);
      setProveedor(editing.proveedor);
      setTipo(editing.tipo);
      setCategoria(editing.categoria);
      setFecha(editing.fecha);
      setEstatus(editing.estatus);
      setRequisicion(editing.requisicion);
      setNumeroOrden(editing.numeroOrden);
      setComentarios(editing.comentarios);
    } else {
      setNumeroTarjeta('');
      setOtSap('');
      setMaquina('');
      setLinea('');
      setActividad('');
      setProveedor('');
      setTipo('Mecánica');
      setCategoria('Roja');
      setFecha(todayIsoDate());
      setEstatus('Abierta');
      setRequisicion('');
      setNumeroOrden('');
      setComentarios('');
    }
    setNewPhotoDataUrl(null);
    setRemovePhoto(false);
    setError('');
  }, [open, editing]);

  if (!open) return null;

  const displayedPhoto = newPhotoDataUrl || (!removePhoto ? existingPhotoUrl : null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    setError('');
    try {
      const compressed = await compressServicePhoto(file);
      setNewPhotoDataUrl(compressed);
      setRemovePhoto(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error al procesar la fotografía.'
      );
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked) return;

    if (!maquina.trim() || !actividad.trim() || !proveedor.trim()) {
      setError('Completa Máquina, Actividad y Proveedor / Entregada a.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        numeroTarjeta,
        otSap,
        maquina,
        linea,
        actividad,
        proveedor,
        tipo,
        categoria,
        fecha,
        estatus,
        requisicion,
        numeroOrden,
        comentarios,
        photoDataUrl: newPhotoDataUrl,
        removePhoto,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar el servicio.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'Editar servicio con proveedor' : 'Nuevo servicio con proveedor'}
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">
            {editing ? 'Detalle de servicio con proveedor' : 'Nuevo servicio con proveedor'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Cerrar formulario"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {isLocked && (
            <div className="px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-md text-xs text-slate-700">
              Este servicio está marcado como <strong>{editing?.estatus}</strong> y no admite cambios.
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                No. Tarjeta
              </label>
              <input
                type="text"
                disabled={isLocked}
                maxLength={FIELD_LIMITS.numeroTarjetaMax}
                value={numeroTarjeta}
                onChange={(e) => setNumeroTarjeta(e.target.value)}
                placeholder="Ej. DFT-21459"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                OT SAP
              </label>
              <input
                type="text"
                disabled={isLocked}
                maxLength={FIELD_LIMITS.otSapMax}
                value={otSap}
                onChange={(e) => setOtSap(e.target.value)}
                placeholder="Ej. 7973790"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Proveedor / Entregada a *
              </label>
              <input
                type="text"
                required
                disabled={isLocked}
                list="proveedores-servicios"
                maxLength={FIELD_LIMITS.proveedorMax}
                value={proveedor}
                onChange={(e) => setProveedor(e.target.value)}
                placeholder="Ej. AARON, DIMETAL"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
              <datalist id="proveedores-servicios">
                {knownProviders.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Máquina *
              </label>
              <input
                type="text"
                required
                disabled={isLocked}
                maxLength={FIELD_LIMITS.maquinaMax}
                value={maquina}
                onChange={(e) => setMaquina(e.target.value)}
                placeholder="Ej. MESA ALIM, CODIFICADOR, Paletizador"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Línea
              </label>
              <input
                type="text"
                disabled={isLocked}
                maxLength={FIELD_LIMITS.lineaMax}
                value={linea}
                onChange={(e) => setLinea(e.target.value)}
                placeholder="Ej. 1, 2, 3"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Actividad / trabajo a realizar *
            </label>
            <textarea
              required
              rows={2}
              disabled={isLocked}
              maxLength={FIELD_LIMITS.actividadMax}
              value={actividad}
              onChange={(e) => setActividad(e.target.value)}
              placeholder="Describe el servicio o falla a atender"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Foto del lugar o máquina donde se realizará el servicio
            </label>
            {displayedPhoto ? (
              <div className="flex items-start gap-4 p-3 border border-slate-200 rounded-md bg-slate-50">
                <img
                  src={displayedPhoto}
                  alt="Vista previa del área de servicio"
                  className="w-36 h-24 object-cover rounded border border-slate-200 bg-white shrink-0"
                />
                <div className="flex flex-wrap gap-2">
                  {!isLocked && (
                    <>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer">
                        <Camera className="w-4 h-4" />
                        Cambiar foto
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setNewPhotoDataUrl(null);
                          setRemovePhoto(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                        Quitar
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              !isLocked && (
                <label className="flex items-center justify-center gap-2.5 px-4 py-5 border border-dashed border-slate-300 rounded-md bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors text-sm text-slate-600">
                  <Camera className="w-5 h-5 text-slate-500" />
                  <span>
                    {compressing
                      ? 'Procesando fotografía...'
                      : 'Tomar foto o seleccionar imagen del equipo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileChange}
                    disabled={compressing}
                    className="sr-only"
                  />
                </label>
              )
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tipo
              </label>
              <select
                disabled={isLocked}
                value={tipo}
                onChange={(e) => setTipo(e.target.value as ServiceType)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              >
                {SERVICE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Categoría
              </label>
              <select
                disabled={isLocked}
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as ServiceCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fecha *
              </label>
              <input
                type="date"
                required
                disabled={isLocked}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estatus
              </label>
              <select
                disabled={isLocked}
                value={estatus}
                onChange={(e) => setEstatus(e.target.value as ServiceStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              >
                {SERVICE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                # Requisición
              </label>
              <input
                type="text"
                disabled={isLocked}
                maxLength={FIELD_LIMITS.requisicionMax}
                value={requisicion}
                onChange={(e) => setRequisicion(e.target.value)}
                placeholder="Si aplica"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                # Orden
              </label>
              <input
                type="text"
                disabled={isLocked}
                maxLength={FIELD_LIMITS.numeroOrdenMax}
                value={numeroOrden}
                onChange={(e) => setNumeroOrden(e.target.value)}
                placeholder="Si ya existe"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Comentarios
              </label>
              <input
                type="text"
                disabled={isLocked}
                maxLength={FIELD_LIMITS.comentariosMax}
                value={comentarios}
                onChange={(e) => setComentarios(e.target.value)}
                placeholder="Ej. Domingo / PCM"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
            >
              {isLocked ? 'Cerrar' : 'Cancelar'}
            </button>
            {!isLocked && (
              <button
                type="submit"
                disabled={saving || compressing}
                className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors"
              >
                {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Registrar servicio'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
