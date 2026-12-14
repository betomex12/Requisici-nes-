import { X } from 'lucide-react';
import { ServiceOrder } from '../types';

interface Props {
  service: ServiceOrder | null;
  photoUrl: string | null;
  onClose: () => void;
}

export function PhotoLightboxModal({ service, photoUrl, onClose }: Props) {
  if (!service || !photoUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Vista de fotografía del servicio"
    >
      <div
        className="bg-white border border-slate-200 rounded-lg max-w-3xl w-full overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <div className="min-w-0 pr-4">
            <h3 className="text-base font-semibold text-slate-900 truncate">
              {service.maquina} {service.linea ? `· Línea ${service.linea}` : ''}
            </h3>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {service.numeroTarjeta ? `Tarjeta ${service.numeroTarjeta}` : 'Sin tarjeta'}
              {service.otSap ? ` · OT SAP ${service.otSap}` : ''}
              {' · '}
              {service.proveedor}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors shrink-0"
            aria-label="Cerrar vista de foto"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-900 flex items-center justify-center max-h-[70vh] overflow-hidden">
          <img
            src={photoUrl}
            alt={`Área de servicio: ${service.maquina}`}
            className="max-h-[70vh] w-auto object-contain"
          />
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 text-sm text-slate-700">
          <span className="font-medium text-slate-900">Actividad: </span>
          {service.actividad}
        </div>
      </div>
    </div>
  );
}
