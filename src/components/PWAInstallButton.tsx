import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        Instalar en dispositivo
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Instalar en iPhone/iPad
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Instrucciones de instalación en iOS"
          >
            <div className="w-full max-w-sm rounded-lg bg-white border border-slate-200 p-6">
              <h3 className="text-base font-semibold text-slate-900">
                Instalar en iPhone o iPad
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                1. Toca el botón <strong>Compartir</strong> en la barra de Safari.
                <br />
                2. Desliza y elige <strong>Agregar a pantalla de inicio</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-md bg-slate-100 py-2 text-sm font-medium text-slate-800 hover:bg-slate-200"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
