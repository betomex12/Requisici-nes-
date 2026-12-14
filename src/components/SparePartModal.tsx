import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  FIELD_LIMITS,
  SPARE_PART_STATUSES,
  SparePartInput,
  SparePartRequest,
  SparePartStatus,
  TERMINAL_SPARE_PART_STATUSES,
} from '../types';
import { todayIsoDate } from '../lib/warehouseApi';

interface Props {
  open: boolean;
  editing: SparePartRequest | null;
  knownProviders: string[];
  onClose: () => void;
  onSave: (input: SparePartInput) => Promise<void>;
}

export function SparePartModal({
  open,
  editing,
  knownProviders,
  onClose,
  onSave,
}: Props) {
  const [alcance, setAlcance] = useState('');
  const [requisicion, setRequisicion] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fechaSolicitud, setFechaSolicitud] = useState(todayIsoDate());
  const [estatus, setEstatus] = useState<SparePartStatus>('Pendiente');
  const [numeroOrden, setNumeroOrden] = useState('');
  const [tiempoEntrega, setTiempoEntrega] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isLocked =
    editing !== null && TERMINAL_SPARE_PART_STATUSES.includes(editing.estatus);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setAlcance(editing.alcance);
      setRequisicion(editing.requisicion);
      setProveedor(editing.proveedor);
      setDescripcion(editing.descripcion);
      setFechaSolicitud(editing.fechaSolicitud);
      setEstatus(editing.estatus);
      setNumeroOrden(editing.numeroOrden);
      setTiempoEntrega(editing.tiempoEntrega);
    } else {
      setAlcance('');
      setRequisicion('');
      setProveedor('');
      setDescripcion('');
      setFechaSolicitud(todayIsoDate());
      setEstatus('Pendiente');
      setNumeroOrden('');
      setTiempoEntrega('');
    }
    setError('');
  }, [open, editing]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked) return;

    if (!alcance.trim() || !requisicion.trim() || !proveedor.trim()) {
      setError('Completa Número de alcance, Número de requisición y Proveedor.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        alcance,
        requisicion,
        proveedor,
        descripcion,
        fechaSolicitud,
        estatus,
        numeroOrden,
        tiempoEntrega,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar la solicitud.'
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
      aria-label={editing ? 'Editar solicitud de refacción' : 'Nueva solicitud de refacción'}
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-xl w-full my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">
            {editing ? 'Detalle de solicitud de refacción' : 'Nueva solicitud de refacción'}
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
              Esta solicitud ya está marcada como <strong>{editing?.estatus}</strong> y no admite cambios.
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número de alcance *
              </label>
              <input
                type="text"
                required
                disabled={isLocked}
                maxLength={FIELD_LIMITS.alcanceMax}
                value={alcance}
                onChange={(e) => setAlcance(e.target.value)}
                placeholder="Ej. ALC-20126"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número de requisición *
              </label>
              <input
                type="text"
                required
                disabled={isLocked}
                maxLength={FIELD_LIMITS.requisicionMax}
                value={requisicion}
                onChange={(e) => setRequisicion(e.target.value)}
                placeholder="Ej. REQ-45812"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Proveedor *
            </label>
            <input
              type="text"
              required
              disabled={isLocked}
              list="proveedores-refacciones"
              maxLength={FIELD_LIMITS.proveedorMax}
              value={proveedor}
              onChange={(e) => setProveedor(e.target.value)}
              placeholder="Ej. Festo Neumática"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
            />
            <datalist id="proveedores-refacciones">
              {knownProviders.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Refacción / descripción breve
            </label>
            <input
              type="text"
              disabled={isLocked}
              maxLength={FIELD_LIMITS.descripcionMax}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Sensor óptico o rodamiento línea 2"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fecha de solicitud *
              </label>
              <input
                type="date"
                required
                disabled={isLocked}
                value={fechaSolicitud}
                onChange={(e) => setFechaSolicitud(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estatus actual de la orden
              </label>
              <select
                disabled={isLocked}
                value={estatus}
                onChange={(e) => setEstatus(e.target.value as SparePartStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              >
                {SPARE_PART_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número de orden (si ya existe)
              </label>
              <input
                type="text"
                disabled={isLocked}
                maxLength={FIELD_LIMITS.numeroOrdenMax}
                value={numeroOrden}
                onChange={(e) => setNumeroOrden(e.target.value)}
                placeholder="Ej. OC-780194"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tiempo de entrega
              </label>
              <input
                type="text"
                disabled={isLocked}
                maxLength={FIELD_LIMITS.tiempoEntregaMax}
                value={tiempoEntrega}
                onChange={(e) => setTiempoEntrega(e.target.value)}
                placeholder="Ej. 5 días hábiles"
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
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors"
              >
                {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Registrar solicitud'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
