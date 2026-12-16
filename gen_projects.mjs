/*
 * Writes the website case studies from portfolio/web-development/projects.json into
 * portfolio.html and the homepage, between the <!-- wx:* --> markers, so they exist
 * without JavaScript. Run after editing the JSON:  node gen_projects.mjs
 * Screenshots live in portfolio/web-development/<id>/ (desktop-N-1440/720.webp, mobile-N.webp).
 */
import fs from 'fs';

const DIR = 'portfolio/web-development/';
const projects = JSON.parse(fs.readFileSync(DIR + 'projects.json', 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pad = (n) => String(n).padStart(2, '0');
const host = (u) => new URL(u).host;

function shot(p, i, sizes, extra = 'loading="lazy"') {
  const base = `${DIR}${p.id}/desktop-${i + 1}`;
  return `<img src="${base}-720.webp" srcset="${base}-720.webp 720w, ${base}-1440.webp 1440w" sizes="${sizes}" width="1440" height="1000" alt="${esc(p.name)} website: ${esc(p.shots[i])}" ${extra} decoding="async">`;
}
function phone(p, i, extra = '') {
  return `<img src="${DIR}${p.id}/mobile-${i + 1}.webp" width="600" height="1298" alt="${esc(p.name)} on a phone, view ${i + 1}" loading="lazy" decoding="async"${extra}>`;
}
const live = (p, cls) => `<a class="${cls}" href="${p.live}" target="_blank" rel="noopener">Explore Live Website <span class="arrow" aria-hidden="true">&nearr;</span><span class="sr-only"> (${esc(p.name)}, opens in a new tab)</span></a>`;

function chapter(p, n) {
  const list = (items) => items.map((t) => `<li>${esc(t)}</li>`).join('');
  return `
    <article class="wx-project wx--${p.layout} wx--${p.id}" id="${p.id}" style="--tone:${p.tone}" data-name="${esc(p.name)}" aria-labelledby="h-${p.id}">
        <header class="wx-head">
            <p class="meta wx-num"><span class="accent">${pad(n + 1)} / ${pad(projects.length)}</span><span>${esc(p.category)}</span><span class="wx-status">${esc(p.status)}</span></p>
            <h2 id="h-${p.id}" class="wx-name">${esc(p.name)}</h2>
            <p class="wx-tag serif">${esc(p.tagline)}</p>
        </header>
        <div class="wx-stage">
            <figure class="wx-browser">
                <div class="wx-bar" aria-hidden="true"><i></i><i></i><i></i><span>${host(p.live)}</span></div>
                <div class="wx-screen">${p.shots.map((_, i) => shot(p, i, '(min-width: 900px) 72vw, 94vw', `loading="lazy" class="${i ? '' : 'is-on'}"`)).join('')}</div>
            </figure>
            ${p.mobile.length ? `<figure class="wx-phone"><div class="wx-screen">${phone(p, 0)}</div></figure>` : ''}
            <div class="wx-views" role="group" aria-label="${esc(p.name)} screens">${p.shots.map((s, i) => `<button type="button" class="meta" data-view="${i}" aria-pressed="${!i}">${esc(s)}</button>`).join('')}</div>
        </div>
        <div class="wx-info">
            <p class="wx-desc">${esc(p.description)}</p>
            <ul class="meta wx-tech" aria-label="Technology">${list(p.tech)}</ul>
            <div class="wx-actions">
                ${live(p, 'btn')}
                <details class="wx-more">
                    <summary class="btn btn--line">View Project Details</summary>
                    <div class="wx-sheet">
                        <p class="meta accent">${esc(p.category)} &middot; ${esc(p.status)}</p>
                        <h3 class="xl">${esc(p.name)}</h3>
                        <div class="wx-sheet-cols">
                            <div><h4 class="meta">Overview</h4><p>${esc(p.description)}</p></div>
                            <div><h4 class="meta">Creative direction</h4><p>${esc(p.concept)}</p></div>
                            <div><h4 class="meta">Designed and developed</h4><ul class="wx-feats">${list(p.built)}</ul></div>
                            <div><h4 class="meta">Implemented features</h4><ul class="wx-feats">${list(p.features)}</ul></div>
                            <div><h4 class="meta">Technologies</h4><p>${esc(p.tech.join(', '))}</p></div>
                            <div><h4 class="meta">Limitations</h4><p>${esc(p.limits)}</p></div>
                        </div>
                        <p class="wx-links">${live(p, 'btn')}${p.repo ? `<a class="btn btn--line" href="${p.repo}" target="_blank" rel="noopener">Source on GitHub <span class="arrow" aria-hidden="true">&nearr;</span></a>` : ''}</p>
                        <div class="wx-sheet-desk">${p.shots.map((s, i) => `<figure>${shot(p, i, '(min-width: 900px) 80vw, 94vw')}<figcaption class="meta">Desktop &middot; ${esc(s)}</figcaption></figure>`).join('')}</div>
                        ${p.mobile.length ? `<div class="wx-sheet-mob">${p.mobile.map((_, i) => `<figure>${phone(p, i)}<figcaption class="meta">Phone &middot; view ${i + 1}</figcaption></figure>`).join('')}</div>` : ''}
                    </div>
                </details>
            </div>
        </div>
    </article>`;
}

/* the opening composition: the first project of each listed id, placed in depth by CSS */
const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const count = WORDS[projects.length] || String(projects.length);
const WALL = ['autosphere', 'morrow', 'construct', 'chicken-dinner', 'curalor'];
function wall() {
  return WALL.map((id, k) => {
    const p = projects.find((x) => x.id === id);
    const i = id === 'autosphere' ? 1 : 0; // the landing page reads best at the centre
    return `<a class="wx-surface s${k + 1}" href="#${id}" data-depth="${[1, 0.55, 0.55, 0.3, 0.3][k]}"><span class="wx-bar" aria-hidden="true"><i></i><i></i><i></i><span>${host(p.live)}</span></span>${shot(p, i, k ? '(min-width: 900px) 30vw, 48vw' : '(min-width: 900px) 52vw, 92vw', k ? 'loading="eager"' : 'fetchpriority="high"')}<b class="meta">${esc(p.name)}</b></a>`;
  }).join('\n            ');
}

const exhibition = `
    <section class="wx-hero env-obsidian wrap" id="websites" aria-labelledby="wx-title">
        <div class="meta wx-kicker"><span>The Digital Experience Archive</span><span class="muted">${count} digital experiences. One independent studio.</span></div>
        <h1 id="wx-title"><span class="mask"><span>Websites,</span></span> <span class="mask"><span><em>engineered.</em></span></span></h1>
        <div class="wx-intro">
            <p class="lede">Independent website builds, self-initiated concepts, interactive experiments and work still in development. Each was designed and developed by the founder, and each can be opened live.</p>
            <p class="meta muted">Every project carries its status.</p>
        </div>
        <div class="wx-wall">
            ${wall()}
        </div>
    </section>

    <div class="wx-exhibit env-obsidian">
        <nav class="wx-rail" aria-label="Website projects"><ol>${projects.map((p, i) => `<li><a href="#${p.id}"><span class="meta">${pad(i + 1)}</span> <span>${esc(p.name)}</span></a></li>`).join('')}</ol><i aria-hidden="true"></i></nav>
${projects.map(chapter).join('\n')}
    </div>
    <dialog class="wx-dialog env-obsidian" aria-label="Project details" data-lenis-prevent><button type="button" class="meta wx-close">Close <span aria-hidden="true">&times;</span></button><div class="wx-dialog-body"></div></dialog>
`;

// range, not data order: working 3D application, one-page story, multi-page site, custom renderer
const HOME = ['autosphere', 'morrow', 'curalor', 'pixtruct'];
const teaser = `
    <section class="web env-obsidian section wrap" id="websites" data-seam aria-labelledby="web-title">
        <div class="section-head meta"><span>Web design &amp; development</span><span class="muted">The primary craft</span></div>
        <div class="web-head">
            <h2 id="web-title" class="xl" data-words>Websites you can <em>open.</em></h2>
            <p class="lede">Designed, coded and deployed by one person. These are captures of the live sites, not mock-ups.</p>
        </div>
        <ul class="web-list">
${HOME.map((id) => {
  const p = projects.find((x) => x.id === id);
  return `            <li class="web-item"><a href="portfolio.html#${p.id}" data-cursor="View">
                <span class="web-shot">${shot(p, 0, '(min-width: 900px) 66vw, 94vw')}<img class="web-alt" src="${DIR}${p.id}/desktop-2-720.webp" srcset="${DIR}${p.id}/desktop-2-720.webp 720w, ${DIR}${p.id}/desktop-2-1440.webp 1440w" sizes="(min-width: 900px) 66vw, 94vw" width="1440" height="1000" alt="" loading="lazy" decoding="async"></span>
                <span class="web-phone">${phone(p, 0)}</span>
                <span class="web-cap"><b class="m">${esc(p.name)}</b><span class="meta muted">${esc(p.category)}</span><span class="meta web-status" style="--tone:${p.tone}">${esc(p.status)}</span></span>
            </a></li>`;
}).join('\n')}
        </ul>
        <div class="web-actions">
            <a class="btn" href="portfolio.html#websites" data-magnetic>Explore all ${projects.length} projects <span class="arrow" aria-hidden="true">&rarr;</span></a>
            <a class="btn btn--line btn--assess" href="index.html?enquiry=assessment#enquiry" data-assess data-magnetic>Get a Free Initial Website Assessment</a>
        </div>
    </section>
`;

function inject(file, key, html) {
  const src = fs.readFileSync(file, 'utf8');
  const re = new RegExp(`(<!-- wx:${key} -->)[\\s\\S]*?(<!-- /wx:${key} -->)`);
  if (!re.test(src)) throw new Error(`${file}: markers wx:${key} not found`);
  fs.writeFileSync(file, src.replace(re, (_, a, b) => a + html + '    ' + b));
}
inject('portfolio.html', 'exhibition', exhibition);
inject('index.html', 'teaser', teaser);
console.log('generated', projects.length, 'case studies');
