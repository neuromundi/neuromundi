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
// Cada tema se nombra en la lengua y con los terminos de CADA mercado: en
// Espana se dice logopedia, en Portugal terapia da fala y en Brasil
// fonoaudiologia. La clave 'es' es Mexico y es la que ya esta publicada: sus
// slugs NO se tocan, porque ya estan en el sitemap y en Google.
const TEMAS = [
  { ok: f => f.profession === 'logopedia' || tiene(f.specialties, 'lenguaje') || tiene(f.intervention_areas, 'lenguaje_habla'),
    es:    { slug: 'terapia-de-lenguaje', nombre: 'Terapia de lenguaje', busca: 'Terapia de lenguaje y comunicación' },
    'es-ES': { slug: 'logopedia', nombre: 'Logopedia', busca: 'Logopedia y terapia del lenguaje' },
    'pt-PT': { slug: 'terapia-da-fala', nombre: 'Terapia da fala', busca: 'Terapia da fala e da comunicação' },
    'pt-BR': { slug: 'fonoaudiologia', nombre: 'Fonoaudiologia', busca: 'Fonoaudiologia e terapia da linguagem' } },

  { ok: f => tiene(f.specialties, 'tea'),
    es:    { slug: 'autismo', nombre: 'Autismo (TEA)', busca: 'Atención del espectro autista' },
    'es-ES': { slug: 'autismo', nombre: 'Autismo (TEA)', busca: 'Atención del trastorno del espectro autista' },
    'pt-PT': { slug: 'autismo', nombre: 'Autismo (PEA)', busca: 'Apoio na perturbação do espectro do autismo' },
    'pt-BR': { slug: 'autismo', nombre: 'Autismo (TEA)', busca: 'Atendimento do transtorno do espectro autista' } },

  { ok: f => tiene(f.specialties, 'tdah'),
    es:    { slug: 'tdah', nombre: 'TDAH', busca: 'Atención del TDAH' },
    'pt-PT': { slug: 'phda', nombre: 'PHDA', busca: 'Apoio na perturbação de hiperatividade e défice de atenção' },
    'pt-BR': { slug: 'tdah', nombre: 'TDAH', busca: 'Atendimento do TDAH' } },

  { ok: f => f.profession === 'neuropediatria',
    es:    { slug: 'neurologia-pediatrica', nombre: 'Neurología pediátrica', busca: 'Neurología infantil' },
    'pt-PT': { slug: 'neurologia-pediatrica', nombre: 'Neurologia pediátrica', busca: 'Neurologia infantil' },
    'pt-BR': { slug: 'neurologia-pediatrica', nombre: 'Neurologia pediátrica', busca: 'Neurologia infantil' } },

  { ok: f => f.profession === 'neurologia',
    es:    { slug: 'neurologia', nombre: 'Neurología', busca: 'Neurología' },
    'pt-PT': { slug: 'neurologia', nombre: 'Neurologia', busca: 'Neurologia' },
    'pt-BR': { slug: 'neurologia', nombre: 'Neurologia', busca: 'Neurologia' } },

  { ok: f => f.profession === 'neuropsicologia' || tiene(f.intervention_areas, 'rehabilitacion_cognitiva'),
    es:    { slug: 'neuropsicologia', nombre: 'Neuropsicología', busca: 'Evaluación y rehabilitación neuropsicológica' },
    'pt-PT': { slug: 'neuropsicologia', nombre: 'Neuropsicologia', busca: 'Avaliação e reabilitação neuropsicológica' },
    'pt-BR': { slug: 'neuropsicologia', nombre: 'Neuropsicologia', busca: 'Avaliação e reabilitação neuropsicológica' } },

  { ok: f => f.profession === 'terapia_ocupacional' || tiene(f.intervention_areas, 'integracion_sensorial') || tiene(f.specialties, 'sensorial'),
    es:    { slug: 'terapia-ocupacional', nombre: 'Terapia ocupacional', busca: 'Terapia ocupacional e integración sensorial' },
    'pt-PT': { slug: 'terapia-ocupacional', nombre: 'Terapia ocupacional', busca: 'Terapia ocupacional e integração sensorial' },
    'pt-BR': { slug: 'terapia-ocupacional', nombre: 'Terapia ocupacional', busca: 'Terapia ocupacional e integração sensorial' } },

  { ok: f => f.profession === 'educacion_especial' || tiene(f.specialties, 'aprendizaje'),
    es:    { slug: 'educacion-especial', nombre: 'Educación especial', busca: 'Educación especial y apoyo al aprendizaje' },
    'es-ES': { slug: 'pedagogia-terapeutica', nombre: 'Pedagogía terapéutica', busca: 'Pedagogía terapéutica y apoyo al aprendizaje' },
    'pt-PT': { slug: 'educacao-especial', nombre: 'Educação especial', busca: 'Educação especial e apoio à aprendizagem' },
    'pt-BR': { slug: 'educacao-especial', nombre: 'Educação especial', busca: 'Educação especial e apoio à aprendizagem' } },

  { ok: f => f.provider_type === 'school' || tiene(f.intervention_areas, 'educacion_inclusiva'),
    es:    { slug: 'escuelas-inclusivas', nombre: 'Escuelas inclusivas', busca: 'Escuelas y centros con educación inclusiva' },
    'es-ES': { slug: 'colegios-inclusivos', nombre: 'Colegios inclusivos', busca: 'Colegios y centros con educación inclusiva' },
    'pt-PT': { slug: 'escolas-inclusivas', nombre: 'Escolas inclusivas', busca: 'Escolas e centros com educação inclusiva' },
    'pt-BR': { slug: 'escolas-inclusivas', nombre: 'Escolas inclusivas', busca: 'Escolas e centros com educação inclusiva' } },

  { ok: f => tiene(f.specialties, 'estimulacion_temprana') || tiene(f.intervention_areas, 'estimulacion_temprana'),
    es:    { slug: 'estimulacion-temprana', nombre: 'Estimulación temprana', busca: 'Estimulación temprana' },
    'es-ES': { slug: 'atencion-temprana', nombre: 'Atención temprana', busca: 'Atención temprana infantil' },
    'pt-PT': { slug: 'intervencao-precoce', nombre: 'Intervenção precoce', busca: 'Intervenção precoce na infância' },
    'pt-BR': { slug: 'estimulacao-precoce', nombre: 'Estimulação precoce', busca: 'Estimulação precoce na infância' } },

  { ok: f => tiene(f.specialties, 'sindrome_down'),
    es:    { slug: 'sindrome-de-down', nombre: 'Síndrome de Down', busca: 'Atención en síndrome de Down' },
    'pt-PT': { slug: 'sindrome-de-down', nombre: 'Síndrome de Down', busca: 'Apoio na síndrome de Down' },
    'pt-BR': { slug: 'sindrome-de-down', nombre: 'Síndrome de Down', busca: 'Atendimento na síndrome de Down' } },

  { ok: f => tiene(f.specialties, 'paralisis_cerebral') || tiene(f.intervention_areas, 'neurorrehabilitacion_motora'),
    es:    { slug: 'paralisis-cerebral', nombre: 'Parálisis cerebral', busca: 'Atención y rehabilitación en parálisis cerebral' },
    'pt-PT': { slug: 'paralisia-cerebral', nombre: 'Paralisia cerebral', busca: 'Apoio e reabilitação na paralisia cerebral' },
    'pt-BR': { slug: 'paralisia-cerebral', nombre: 'Paralisia cerebral', busca: 'Atendimento e reabilitação na paralisia cerebral' } },

  { ok: f => tiene(f.intervention_areas, 'manejo_epilepsia'),
    es:    { slug: 'epilepsia', nombre: 'Epilepsia', busca: 'Diagnóstico y manejo de la epilepsia' },
    'pt-PT': { slug: 'epilepsia', nombre: 'Epilepsia', busca: 'Diagnóstico e acompanhamento da epilepsia' },
    'pt-BR': { slug: 'epilepsia', nombre: 'Epilepsia', busca: 'Diagnóstico e acompanhamento da epilepsia' } },

  { ok: f => f.profession === 'psicologia_clinica' || f.profession === 'paidopsiquiatria' || f.profession === 'psiquiatria',
    es:    { slug: 'psicologia-infantil', nombre: 'Psicología infantil', busca: 'Psicología y paidopsiquiatría' },
    'pt-PT': { slug: 'psicologia-infantil', nombre: 'Psicologia infantil', busca: 'Psicologia e pedopsiquiatria' },
    'pt-BR': { slug: 'psicologia-infantil', nombre: 'Psicologia infantil', busca: 'Psicologia e psiquiatria infantil' } },

  { ok: f => f.profession === 'fisioterapia' || tiene(f.intervention_areas, 'hidroterapia') || tiene(f.intervention_areas, 'motricidad'),
    es:    { slug: 'fisioterapia-y-rehabilitacion', nombre: 'Fisioterapia y rehabilitación', busca: 'Fisioterapia y rehabilitación neurológica' },
    'pt-PT': { slug: 'fisioterapia-e-reabilitacao', nombre: 'Fisioterapia e reabilitação', busca: 'Fisioterapia e reabilitação neurológica' },
    'pt-BR': { slug: 'fisioterapia-e-reabilitacao', nombre: 'Fisioterapia e reabilitação', busca: 'Fisioterapia e reabilitação neurológica' } },

  { ok: f => f.profession === 'taa_equinoterapia',
    es:    { slug: 'terapias-con-animales', nombre: 'Terapias asistidas con animales', busca: 'Equinoterapia y terapias asistidas con animales' },
    'pt-PT': { slug: 'terapias-com-animais', nombre: 'Terapias assistidas por animais', busca: 'Hipoterapia e terapias assistidas por animais' },
    'pt-BR': { slug: 'terapias-com-animais', nombre: 'Terapias assistidas por animais', busca: 'Equoterapia e terapias assistidas por animais' } },

  // Estos dos salen del TIPO de prestador, no de la clasificacion fina. Son los
  // unicos que funcionan en Espana, Portugal y Brasil, donde las 564 fichas
  // estan sin clasificar (sin profesion, sin especialidad y sin area).
  { ok: f => f.provider_type === 'clinic',
    es:    { slug: 'clinicas-y-centros', nombre: 'Clínicas y centros', busca: 'Clínicas y centros de atención' },
    'pt-PT': { slug: 'clinicas-e-centros', nombre: 'Clínicas e centros', busca: 'Clínicas e centros de atendimento' },
    'pt-BR': { slug: 'clinicas-e-centros', nombre: 'Clínicas e centros', busca: 'Clínicas e centros de atendimento' } },

  { ok: f => f.provider_type === 'service_provider',
    es:    { slug: 'profesionales', nombre: 'Profesionales independientes', busca: 'Profesionales que atienden por cuenta propia' },
    'pt-PT': { slug: 'profissionais', nombre: 'Profissionais independentes', busca: 'Profissionais em nome individual' },
    'pt-BR': { slug: 'profissionais', nombre: 'Profissionais independentes', busca: 'Profissionais autônomos' } },

  { ok: f => f.provider_type === 'ngo',
    es:    { slug: 'organizaciones-civiles', nombre: 'Organizaciones civiles', busca: 'Asociaciones y organizaciones de la sociedad civil' },
    'es-ES': { slug: 'asociaciones', nombre: 'Asociaciones', busca: 'Asociaciones y entidades sin ánimo de lucro' },
    'pt-PT': { slug: 'associacoes', nombre: 'Associações', busca: 'Associações e organizações sem fins lucrativos' },
    'pt-BR': { slug: 'associacoes', nombre: 'Associações', busca: 'Associações e organizações sem fins lucrativos' } },
];

// Mercados. Mexico se agrupa por ESTADO (asi esta publicado y asi se queda);
// Espana y Portugal no tienen estado en ninguna ficha y Brasil casi tampoco,
// asi que esos tres se agrupan por PAIS.
const MERCADOS = [
  { pais: 'México',   modo: 'estado', lang: 'es',    htmlLang: 'es' },
  { pais: 'España',   modo: 'pais',   lang: 'es-ES', htmlLang: 'es', zona: 'espana',   titulo: 'España' },
  { pais: 'Portugal', modo: 'pais',   lang: 'pt-PT', htmlLang: 'pt', zona: 'portugal', titulo: 'Portugal' },
  { pais: 'Brasil',   modo: 'pais',   lang: 'pt-BR', htmlLang: 'pt', zona: 'brasil',   titulo: 'Brasil' },
];

// Los textos fijos de la pagina, por lengua.
const T = {
  es: { directorio: 'Directorio', completo: 'Buscar en el directorio completo',
        porEsp: 'Por especialidad en', otrasZonas: 'Otros estados', otrasEsp: 'Otras especialidades en',
        enOtras: 'en otros estados', opciones: 'opciones', perfiles: 'perfiles del directorio de Neuromundi',
        pie: 'Neuromundi es la comunidad global de neurodesarrollo, neurodivergencias y afecciones neurológicas. ¿Es suyo alguno de estos perfiles? Puede reclamarlo y completarlo desde',
        elDir: 'el directorio', enc: 'Especialistas y servicios en', h1zona: 'Neurodesarrollo y neurodivergencias en' },
  pt: { directorio: 'Diretório', completo: 'Pesquisar no diretório completo',
        porEsp: 'Por especialidade em', otrasZonas: 'Outros países', otrasEsp: 'Outras especialidades em',
        enOtras: 'noutros países', opciones: 'opções', perfiles: 'perfis do diretório da Neuromundi',
        pie: 'A Neuromundi é a comunidade global de neurodesenvolvimento, neurodivergências e afeções neurológicas. Algum destes perfis é seu? Pode reclamá-lo e completá-lo a partir d',
        elDir: 'o diretório', enc: 'Especialistas e serviços em', h1zona: 'Neurodesenvolvimento e neurodivergências em' },
};

const tiene = (arr, v) => Array.isArray(arr) && arr.includes(v);

function slug(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = s => esc(s).replace(/"/g, '&quot;');
const nombreDe = f => (f.business_name || [f.title_prefix, f.full_name].filter(Boolean).join(' ') || '').trim();

// Nombre, slug y descripcion del tema en el mercado que toque, con respaldo al
// castellano de Mexico si ese mercado no lo traduce.
const temaEn = (tema, lang) => tema[lang] || tema.es;

function pagina({ htmlLang, t, title, desc, canonical, h1, entradilla, fichas, enlaces, migas }) {
  const items = fichas.map(f => {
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
    '@context': 'https://schema.org', '@type': 'ItemList', name: h1,
    numberOfItems: fichas.length,
    itemListElement: fichas.slice(0, 100).map((f, i) => ({
      '@type': 'ListItem', position: i + 1, name: nombreDe(f), url: `${ORIGIN}/proveedor/${f.id}`,
    })),
  };

  return `<!doctype html>
<html lang="${htmlLang}">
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
  <a class="cta" href="${ORIGIN}/directorio">${esc(t.completo)}</a>
  ${enlaces}
  <footer><p>${esc(t.pie)} <a href="${ORIGIN}/directorio">${esc(t.elDir)}</a>.</p></footer>
</main>
</body>
</html>
`;
}

function bloqueEnlaces(titulo, pares) {
  if (!pares.length) return '';
  return `<section class="o"><h2>${esc(titulo)}</h2>\n` +
    pares.map(([tt, u]) => `    <a href="${escAttr(u)}">${esc(tt)}</a>`).join('\n') + `\n  </section>`;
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
    console.warn('[gen-landings] Sin VITE_SUPABASE_URL/ANON_KEY: se omiten las páginas por zona y tema.');
    return;
  }
  if (!existsSync(DIST)) { console.warn('[gen-landings] No existe dist/: se omite.'); return; }

  const urls = [];
  const indice = [];   // lo lee el bloque de enlaces del buscador de la SPA
  let paginas = 0;

  for (const mercado of MERCADOS) {
    const t = T[mercado.lang.slice(0, 2)] || T.es;
    const fichas = await traer(mercado.pais);
    console.log(`[gen-landings] ${mercado.pais}: ${fichas.length} fichas.`);

    // Zonas: por estado (México) o una sola por país (España, Portugal, Brasil).
    const zonas = new Map();
    if (mercado.modo === 'estado') {
      for (const f of fichas) {
        const e = (f.state || '').trim();
        if (!e) continue;
        if (!zonas.has(e)) zonas.set(e, []);
        zonas.get(e).push(f);
      }
    } else {
      zonas.set(mercado.titulo || mercado.pais, fichas);
    }

    const vivas = [...zonas.entries()]
      .filter(([, arr]) => arr.length >= MINIMO)
      .sort((a, b) => b[1].length - a[1].length)
      .map(([nombre, arr]) => ({
        nombre, arr,
        slug: mercado.modo === 'estado' ? slug(nombre) : (mercado.zona || slug(nombre)),
      }));

    for (const zona of vivas) {
      const dirZona = join(DIST, 'directorio', zona.slug);
      mkdirSync(dirZona, { recursive: true });

      const temasVivos = TEMAS
        .map(tema => ({ tema, info: temaEn(tema, mercado.lang), lista: zona.arr.filter(tema.ok) }))
        .filter(x => x.lista.length >= MINIMO);

      const otrasZonas = vivas.filter(z => z.slug !== zona.slug).slice(0, 12)
        .map(z => [z.nombre, `${ORIGIN}/directorio/${z.slug}`]);

      // --- Página de la zona ---------------------------------------------
      writeFileSync(join(dirZona, 'index.html'), pagina({
        htmlLang: mercado.htmlLang, t,
        title: `${t.enc} ${zona.nombre} | Neuromundi`,
        desc: `${zona.arr.length} ${t.perfiles} ${t.directorio === 'Diretório' ? 'em' : 'en'} ${zona.nombre}.`,
        canonical: `${ORIGIN}/directorio/${zona.slug}`,
        h1: `${t.h1zona} ${zona.nombre}`,
        entradilla: `${zona.arr.length} ${t.perfiles}.`,
        fichas: zona.arr.slice(0, 60),
        enlaces:
          bloqueEnlaces(`${t.porEsp} ${zona.nombre}`,
            temasVivos.map(x => [`${x.info.nombre} (${x.lista.length})`, `${ORIGIN}/directorio/${zona.slug}/${x.info.slug}`])) +
          bloqueEnlaces(t.otrasZonas, otrasZonas),
        migas: `<a href="${ORIGIN}/directorio">${esc(t.directorio)}</a> › ${esc(zona.nombre)}`,
      }), 'utf8');
      urls.push(`${ORIGIN}/directorio/${zona.slug}`);
      paginas++;
      indice.push({
        zona: zona.nombre, slug: zona.slug, pais: mercado.pais, total: zona.arr.length,
        temas: temasVivos.map(x => ({ slug: x.info.slug, nombre: x.info.nombre, n: x.lista.length })),
      });

      // --- Una página por tema -------------------------------------------
      for (const { tema, info, lista } of temasVivos) {
        const otrosTemas = temasVivos.filter(x => x.info.slug !== info.slug)
          .map(x => [x.info.nombre, `${ORIGIN}/directorio/${zona.slug}/${x.info.slug}`]);
        const mismoTema = vivas.filter(z => z.slug !== zona.slug && z.arr.filter(tema.ok).length >= MINIMO)
          .slice(0, 10)
          .map(z => [`${info.nombre} — ${z.nombre}`, `${ORIGIN}/directorio/${z.slug}/${temaEn(tema, mercado.lang).slug}`]);

        writeFileSync(join(dirZona, `${info.slug}.html`), pagina({
          htmlLang: mercado.htmlLang, t,
          title: `${info.nombre} ${t.directorio === 'Diretório' ? 'em' : 'en'} ${zona.nombre} — ${lista.length} ${t.opciones} | Neuromundi`,
          desc: `${lista.length} ${t.opciones}: ${info.busca} ${t.directorio === 'Diretório' ? 'em' : 'en'} ${zona.nombre}. Neuromundi.`,
          canonical: `${ORIGIN}/directorio/${zona.slug}/${info.slug}`,
          h1: `${info.nombre} ${t.directorio === 'Diretório' ? 'em' : 'en'} ${zona.nombre}`,
          entradilla: `${info.busca}. ${lista.length} ${t.perfiles}.`,
          fichas: lista.slice(0, 100),
          enlaces: bloqueEnlaces(`${t.otrasEsp} ${zona.nombre}`, otrosTemas) +
                   bloqueEnlaces(`${info.nombre} ${t.enOtras}`, mismoTema),
          migas: `<a href="${ORIGIN}/directorio">${esc(t.directorio)}</a> › <a href="${ORIGIN}/directorio/${zona.slug}">${esc(zona.nombre)}</a> › ${esc(info.nombre)}`,
        }), 'utf8');
        urls.push(`${ORIGIN}/directorio/${zona.slug}/${info.slug}`);
        paginas++;
      }
    }
  }

  // Indice para la aplicacion: el buscador del directorio lo lee para pintar
  // sus enlaces sin que haya que repetir aqui la lista de zonas.
  writeFileSync(join(DIST, 'directorio-zonas.json'), JSON.stringify(indice), 'utf8');
  console.log(`[gen-landings] dist/directorio-zonas.json con ${indice.length} zonas`);

  const smPath = join(DIST, 'sitemap.xml');
  if (existsSync(smPath)) {
    const sm = readFileSync(smPath, 'utf8');
    const nuevas = urls.map(u => `  <url><loc>${u}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`).join('\n');
    writeFileSync(smPath, sm.replace('</urlset>', `${nuevas}\n</urlset>`), 'utf8');
    console.log(`[gen-landings] ${urls.length} direcciones añadidas a dist/sitemap.xml`);
  } else {
    console.warn('[gen-landings] No se encontró dist/sitemap.xml: no se añadieron las direcciones.');
  }
  console.log(`[gen-landings] ${paginas} páginas generadas en dist/directorio/`);
}

try { await main(); } catch (e) {
  console.warn('[gen-landings] AVISO: no se generaron las páginas por zona y tema:', e?.message ?? e);
}
