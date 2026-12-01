// ============================================================================
// gen-landings.mjs — páginas de búsqueda por ESTADO y TEMA, estáticas.
//
// POR QUE EXISTE (30 nov 2026). Medido: el directorio tiene 1,818 fichas y
// Google sólo conoce 32 direcciones del sitio, todas fijas. Buscando "terapia
// de lenguaje para ninos en Queretaro" Neuromundi no aparece en los primeros
// 30 resultados; si aparecen Doctoralia, psico.mx y una de nuestras propias
// fichas. La razon no es el posicionamiento: es que no existe una sola pagina
// que responda a esa busqueda.
//
// Las fichas sueltas (/proveedor/<id>) siguen en noindex a proposito: una
// ficha sembrada sin descripcion ni contacto visible es contenido delgado y
// Google la marca como Duplicada/Soft 404 (por eso se puso el noindex en el
// .htaccess, y esa decision se respeta).
//
// Lo que si merece indexarse es la LISTA: "terapia de lenguaje en Queretaro"
// con 20 o 40 prestadores reales es contenido unico y util. Eso es lo que esta
// pagina genera.
//
// Son HTML autonomos, no el cascaron de la SPA: el contenido tiene que estar
// en el HTML para que valga, y asi no pelea con la hidratacion de React.
//
// Se ejecuta despues de `vite build` (ver package.json). NO es fatal: si
// Supabase no responde, avisa y termina con exito para no tumbar el despliegue.
// ============================================================================
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const ORIGIN = 'https://www.neuromundi.com';
const MINIMO = 5; // menos de esto es una lista pobre: no se genera

const SB_URL = process.env.VITE_SUPABASE_URL;
const SB_KEY = process.env.VITE_SUPABASE_ANON_KEY;

// ---------------------------------------------------------------------------
// Los TEMAS son las busquedas que la gente escribe de verdad, no nuestra
// taxonomia interna. Cada uno dice que fichas lo cumplen.
// ---------------------------------------------------------------------------
const TEMAS = [
  { slug: 'terapia-de-lenguaje', nombre: 'Terapia de lenguaje',
    busca: 'Terapia de lenguaje y comunicación',
    ok: f => f.profession === 'logopedia' || tiene(f.specialties, 'lenguaje') || tiene(f.intervention_areas, 'lenguaje_habla') },
  { slug: 'autismo', nombre: 'Autismo (TEA)',
    busca: 'Atención del espectro autista',
    ok: f => tiene(f.specialties, 'tea') },
  { slug: 'tdah', nombre: 'TDAH',
    busca: 'Atención del TDAH',
    ok: f => tiene(f.specialties, 'tdah') },
  { slug: 'neurologia-pediatrica', nombre: 'Neurología pediátrica',
    busca: 'Neurología infantil',
    ok: f => f.profession === 'neuropediatria' },
  { slug: 'neurologia', nombre: 'Neurología',
    busca: 'Neurología',
    ok: f => f.profession === 'neurologia' },
  { slug: 'neuropsicologia', nombre: 'Neuropsicología',
    busca: 'Evaluación y rehabilitación neuropsicológica',
    ok: f => f.profession === 'neuropsicologia' || tiene(f.intervention_areas, 'rehabilitacion_cognitiva') },
  { slug: 'terapia-ocupacional', nombre: 'Terapia ocupacional',
    busca: 'Terapia ocupacional e integración sensorial',
    ok: f => f.profession === 'terapia_ocupacional' || tiene(f.intervention_areas, 'integracion_sensorial') || tiene(f.specialties, 'sensorial') },
  { slug: 'educacion-especial', nombre: 'Educación especial',
    busca: 'Educación especial y apoyo al aprendizaje',
    ok: f => f.profession === 'educacion_especial' || tiene(f.specialties, 'aprendizaje') },
  { slug: 'escuelas-inclusivas', nombre: 'Escuelas inclusivas',
    busca: 'Escuelas y centros con educación inclusiva',
    ok: f => f.provider_type === 'school' || tiene(f.intervention_areas, 'educacion_inclusiva') },
  { slug: 'estimulacion-temprana', nombre: 'Estimulación temprana',
    busca: 'Estimulación temprana',
    ok: f => tiene(f.specialties, 'estimulacion_temprana') || tiene(f.intervention_areas, 'estimulacion_temprana') },
  { slug: 'sindrome-de-down', nombre: 'Síndrome de Down',
    busca: 'Atención en síndrome de Down',
    ok: f => tiene(f.specialties, 'sindrome_down') },
  { slug: 'paralisis-cerebral', nombre: 'Parálisis cerebral',
    busca: 'Atención y rehabilitación en parálisis cerebral',
    ok: f => tiene(f.specialties, 'paralisis_cerebral') || tiene(f.intervention_areas, 'neurorrehabilitacion_motora') },
  { slug: 'epilepsia', nombre: 'Epilepsia',
    busca: 'Diagnóstico y manejo de la epilepsia',
    ok: f => tiene(f.intervention_areas, 'manejo_epilepsia') },
  { slug: 'psicologia-infantil', nombre: 'Psicología infantil',
    busca: 'Psicología y paidopsiquiatría',
    ok: f => f.profession === 'psicologia_clinica' || f.profession === 'paidopsiquiatria' || f.profession === 'psiquiatria' },
  { slug: 'fisioterapia-y-rehabilitacion', nombre: 'Fisioterapia y rehabilitación',
    busca: 'Fisioterapia y rehabilitación neurológica',
    ok: f => f.profession === 'fisioterapia' || tiene(f.intervention_areas, 'hidroterapia') || tiene(f.intervention_areas, 'motricidad') },
  { slug: 'terapias-con-animales', nombre: 'Terapias asistidas con animales',
    busca: 'Equinoterapia y terapias asistidas con animales',
    ok: f => f.profession === 'taa_equinoterapia' },
  { slug: 'organizaciones-civiles', nombre: 'Organizaciones civiles',
    busca: 'Asociaciones y organizaciones de la sociedad civil',
    ok: f => f.provider_type === 'ngo' },
];

const tiene = (arr, v) => Array.isArray(arr) && arr.includes(v);

function slug(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = s => esc(s).replace(/"/g, '&quot;');

function nombreDe(f) {
  return (f.business_name || [f.title_prefix, f.full_name].filter(Boolean).join(' ') || '').trim();
}

// ---------------------------------------------------------------------------
// La pagina. Autonoma, ligera y con el contenido en el HTML.
// ---------------------------------------------------------------------------
function pagina({ title, desc, canonical, h1, entradilla, fichas, enlaces, migas }) {
  const items = fichas.map((f, i) => {
    const n = nombreDe(f);
    const donde = [f.city, f.state].filter(Boolean).join(', ');
    const que = f.services_offered ? String(f.services_offered).replace(/\s+/g, ' ').trim().slice(0, 160) : '';
    return `      <li class="t">
        <a class="n" href="${ORIGIN}/proveedor/${escAttr(f.id)}">${esc(n)}</a>
        ${donde ? `<p class="d">${esc(donde)}</p>` : ''}
        ${que ? `<p class="q">${esc(que)}</p>` : ''}
      </li>`;
  }).join('\n');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: h1,
    numberOfItems: fichas.length,
    itemListElement: fichas.slice(0, 100).map((f, i) => ({
      '@type': 'ListItem', position: i + 1, name: nombreDe(f), url: `${ORIGIN}/proveedor/${f.id}`,
    })),
  };

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${escAttr(desc)}" />
<link rel="canonical" href="${escAttr(canonical)}" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${escAttr(title)}" />
<meta property="og:description" content="${escAttr(desc)}" />
<meta property="og:url" content="${escAttr(canonical)}" />
<link rel="icon" href="/favicon-32.png" />
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>
:root{--az:#0369a1;--cl:#0ea5e9;--tx:#0f172a;--gr:#64748b;--bd:#e2e8f0;--bg:#fff}
*{box-sizing:border-box}
body{font-family:Arial,Helvetica,sans-serif;color:var(--tx);background:var(--bg);margin:0;line-height:1.5}
header{background:linear-gradient(90deg,var(--cl),var(--az));color:#fff;padding:14px 20px}
header a{color:#fff;text-decoration:none;font-weight:800;letter-spacing:.04em}
main{max-width:900px;margin:0 auto;padding:24px 20px 56px}
nav.m{font-size:13px;color:var(--gr);margin-bottom:14px}
nav.m a{color:var(--az)}
h1{font-size:26px;margin:0 0 10px}
p.e{color:var(--gr);margin:0 0 22px}
ul.l{list-style:none;padding:0;margin:0;display:grid;gap:12px}
li.t{border:1px solid var(--bd);border-radius:12px;padding:14px 16px}
a.n{font-weight:700;color:var(--az);text-decoration:none;font-size:17px}
p.d{margin:4px 0 0;color:var(--tx);font-size:14px}
p.q{margin:6px 0 0;color:var(--gr);font-size:13px}
section.o{margin-top:34px;border-top:1px solid var(--bd);padding-top:18px}
section.o h2{font-size:16px;margin:0 0 10px}
section.o a{display:inline-block;margin:0 10px 8px 0;color:var(--az);font-size:14px}
footer{border-top:1px solid var(--bd);margin-top:34px;padding-top:16px;color:var(--gr);font-size:13px}
footer a{color:var(--az)}
.cta{display:inline-block;margin-top:18px;background:var(--cl);color:#fff;text-decoration:none;font-weight:700;padding:11px 18px;border-radius:12px}
</style>
</head>
<body>
<header><a href="${ORIGIN}/">NEUROMUNDI</a></header>
<main>
  <nav class="m">${migas}</nav>
  <h1>${esc(h1)}</h1>
  <p class="e">${esc(entradilla)}</p>
  <ul class="l">
${items}
  </ul>
  <a class="cta" href="${ORIGIN}/directorio">Buscar en el directorio completo</a>
  ${enlaces}
  <footer>
    <p>Neuromundi es la comunidad global de neurodesarrollo, neurodivergencias y afecciones neurológicas.
    ¿Es suyo alguno de estos perfiles? Puede reclamarlo y completarlo desde
    <a href="${ORIGIN}/directorio">el directorio</a>.</p>
  </footer>
</main>
</body>
</html>
`;
}

function bloqueEnlaces(titulo, pares) {
  if (!pares.length) return '';
  return `<section class="o"><h2>${esc(titulo)}</h2>\n` +
    pares.map(([t, u]) => `    <a href="${escAttr(u)}">${esc(t)}</a>`).join('\n') +
    `\n  </section>`;
}

async function traer(pais) {
  const sel = 'id,business_name,full_name,title_prefix,state,city,country,provider_type,profession,specialties,intervention_areas,services_offered';
  let todas = [], desde = 0;
  for (;;) {
    const url = `${SB_URL}/rest/v1/directorio_publico_seguro?select=${sel}&country=eq.${encodeURIComponent(pais)}&order=id&offset=${desde}&limit=1000`;
    const r = await fetch(url, { headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}` } });
    if (!r.ok) throw new Error(`REST ${r.status}`);
    const j = await r.json();
    if (!Array.isArray(j) || !j.length) break;
    todas = todas.concat(j);
    if (j.length < 1000) break;
    desde += 1000;
  }
  return todas;
}

async function main() {
  if (!SB_URL || !SB_KEY) {
    console.warn('[gen-landings] Sin VITE_SUPABASE_URL/ANON_KEY: se omiten las páginas por estado y tema.');
    return;
  }
  if (!existsSync(DIST)) {
    console.warn('[gen-landings] No existe dist/: se omite.');
    return;
  }

  const fichas = await traer('México');
  console.log(`[gen-landings] ${fichas.length} fichas de México leídas.`);

  // Agrupa por estado
  const porEstado = new Map();
  for (const f of fichas) {
    const e = (f.state || '').trim();
    if (!e) continue;
    if (!porEstado.has(e)) porEstado.set(e, []);
    porEstado.get(e).push(f);
  }

  const urls = [];
  let paginas = 0;

  // Indice de estados que si tienen pagina
  const estadosConPagina = [...porEstado.entries()]
    .filter(([, arr]) => arr.length >= MINIMO)
    .sort((a, b) => b[1].length - a[1].length);

  for (const [estado, arrEstado] of estadosConPagina) {
    const eSlug = slug(estado);
    const dirEstado = join(DIST, 'directorio', eSlug);
    mkdirSync(dirEstado, { recursive: true });

    // Que temas tienen suficientes fichas en este estado
    const temasVivos = TEMAS
      .map(t => ({ t, lista: arrEstado.filter(t.ok) }))
      .filter(x => x.lista.length >= MINIMO);

    // --- Página del estado -------------------------------------------------
    const otrosEstados = estadosConPagina
      .filter(([e2]) => e2 !== estado).slice(0, 12)
      .map(([e2]) => [e2, `${ORIGIN}/directorio/${slug(e2)}`]);

    const enlacesEstado =
      bloqueEnlaces('Por especialidad en ' + estado,
        temasVivos.map(x => [`${x.t.nombre} (${x.lista.length})`, `${ORIGIN}/directorio/${eSlug}/${x.t.slug}`])) +
      bloqueEnlaces('Otros estados', otrosEstados);

    const titEstado = `Especialistas y servicios en ${estado} | Neuromundi`;
    const descEstado = `${arrEstado.length} especialistas, clínicas, escuelas inclusivas y organizaciones de neurodesarrollo, neurodivergencias y afecciones neurológicas en ${estado}, México.`;
    writeFileSync(join(dirEstado, 'index.html'), pagina({
      title: titEstado, desc: descEstado,
      canonical: `${ORIGIN}/directorio/${eSlug}`,
      h1: `Neurodesarrollo y neurodivergencias en ${estado}`,
      entradilla: `${arrEstado.length} perfiles del directorio de Neuromundi en ${estado}. Elija una especialidad o revise la lista completa.`,
      fichas: arrEstado.slice(0, 60),
      enlaces: enlacesEstado,
      migas: `<a href="${ORIGIN}/directorio">Directorio</a> › ${esc(estado)}`,
    }), 'utf8');
    urls.push(`${ORIGIN}/directorio/${eSlug}`);
    paginas++;

    // --- Una página por tema ----------------------------------------------
    for (const { t, lista } of temasVivos) {
      const otrosTemas = temasVivos.filter(x => x.t.slug !== t.slug)
        .map(x => [x.t.nombre, `${ORIGIN}/directorio/${eSlug}/${x.t.slug}`]);
      // El mismo tema en otros estados: enlace util y rastreo entre estados
      const mismoTemaOtros = estadosConPagina
        .filter(([e2, a2]) => e2 !== estado && a2.filter(t.ok).length >= MINIMO)
        .slice(0, 10)
        .map(([e2]) => [`${t.nombre} en ${e2}`, `${ORIGIN}/directorio/${slug(e2)}/${t.slug}`]);

      const title = `${t.nombre} en ${estado} — ${lista.length} opciones | Neuromundi`;
      const desc = `${lista.length} opciones de ${t.nombre.toLowerCase()} en ${estado}: ${t.busca.toLowerCase()}. Directorio verificado de Neuromundi.`;
      writeFileSync(join(dirEstado, `${t.slug}.html`), pagina({
        title, desc,
        canonical: `${ORIGIN}/directorio/${eSlug}/${t.slug}`,
        h1: `${t.nombre} en ${estado}`,
        entradilla: `${t.busca} en ${estado}. ${lista.length} perfiles del directorio de Neuromundi.`,
        fichas: lista.slice(0, 100),
        enlaces: bloqueEnlaces(`Otras especialidades en ${estado}`, otrosTemas) +
                 bloqueEnlaces(`${t.nombre} en otros estados`, mismoTemaOtros),
        migas: `<a href="${ORIGIN}/directorio">Directorio</a> › <a href="${ORIGIN}/directorio/${eSlug}">${esc(estado)}</a> › ${esc(t.nombre)}`,
      }), 'utf8');
      urls.push(`${ORIGIN}/directorio/${eSlug}/${t.slug}`);
      paginas++;
    }
  }

  // --- Sitemap: se añaden al que ya existe ---------------------------------
  const smPath = join(DIST, 'sitemap.xml');
  if (existsSync(smPath)) {
    const sm = readFileSync(smPath, 'utf8');
    const nuevas = urls
      .map(u => `  <url><loc>${u}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`)
      .join('\n');
    writeFileSync(smPath, sm.replace('</urlset>', `${nuevas}\n</urlset>`), 'utf8');
    console.log(`[gen-landings] ${urls.length} direcciones añadidas a dist/sitemap.xml`);
  } else {
    console.warn('[gen-landings] No se encontró dist/sitemap.xml: no se añadieron las direcciones.');
  }

  console.log(`[gen-landings] ${paginas} páginas generadas en dist/directorio/`);
}

try {
  await main();
} catch (e) {
  console.warn('[gen-landings] AVISO: no se generaron las páginas por estado y tema:', e?.message ?? e);
}
