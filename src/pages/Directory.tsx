/**
 * Directory — directorio público. Monta DirectorySearch y navega al perfil del
 * proveedor seleccionado.
 *
 * Debajo del buscador va el bloque de ZONAS (30 nov 2026). Las páginas por
 * estado y tema (/directorio/<zona>/<tema>) son HTML estáticos que genera
 * scripts/gen-landings.mjs en cada despliegue: son las que pueden competir en
 * buscadores por "terapia de lenguaje en Querétaro", donde hoy no aparecemos.
 * Sin enlaces desde aquí sólo se llegaba a ellas por el sitemap; con ellos las
 * ve también quien ya está en el sitio y el rastreo es más rápido.
 *
 * La lista NO se escribe aquí: se lee de /directorio-zonas.json, que el mismo
 * generador deja en dist/. Así no hay dos listas que mantener. Si el archivo
 * falta (desarrollo local, o un despliegue sin el paso del generador) el
 * bloque sencillamente no se pinta.
 *
 * Son enlaces <a> normales, no de React Router: llevan a páginas estáticas
 * fuera de la aplicación.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DirectorySearch } from '@/components/directory';

type Tema = { slug: string; nombre: string; n: number };
type Zona = { zona: string; slug: string; pais: string; total: number; temas: Tema[] };

export function Directory() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [zonas, setZonas] = useState<Zona[]>([]);

  useEffect(() => {
    let vivo = true;
    fetch('/directorio-zonas.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((j) => { if (vivo && Array.isArray(j)) setZonas(j); })
      .catch(() => { /* sin índice no se pinta el bloque: no es un error */ });
    return () => { vivo = false; };
  }, []);

  return (
    <>
      <DirectorySearch onViewProfile={(id) => navigate(`/proveedor/${id}`)} />

      {zonas.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 pb-16 pt-4">
          <h2 className="mb-4 text-base font-semibold text-slate-700 dark:text-slate-200">
            {t('directory.zonasTitulo', 'Búsquedas frecuentes por zona')}
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {zonas.map((z) => (
              <div key={z.slug} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <a
                  href={`/directorio/${z.slug}`}
                  className="font-semibold text-sky-700 hover:underline dark:text-sky-400"
                >
                  {z.zona}
                </a>
                <span className="ml-1 text-xs text-slate-500">({z.total})</span>
                <ul className="mt-2 space-y-1">
                  {z.temas.slice(0, 6).map((tema) => (
                    <li key={tema.slug}>
                      <a
                        href={`/directorio/${z.slug}/${tema.slug}`}
                        className="text-sm text-slate-600 hover:text-sky-700 hover:underline dark:text-slate-300"
                      >
                        {tema.nombre} <span className="text-xs text-slate-400">({tema.n})</span>
                      </a>
                    </li>
                  ))}
                </ul>
                {z.temas.length > 6 && (
                  <a
                    href={`/directorio/${z.slug}`}
                    className="mt-2 inline-block text-xs text-sky-700 hover:underline dark:text-sky-400"
                  >
                    {t('directory.zonasVerTodo', 'Ver todas las especialidades de')} {z.zona}
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
