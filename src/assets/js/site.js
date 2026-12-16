// JATF2 — scripts do site. Sem dependências e sem script inline (a CSP bloqueia inline).
{
  // No celular, mostra a página atual no menu que rola de lado
  document.querySelector('.menu [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });

  // Galeria da HUD: miniatura troca a imagem principal
  document.addEventListener('click', (e) => {
    const m = e.target.closest('button[data-g]');
    if (!m) return;
    const img = document.getElementById('g-img');
    img.src = m.dataset.g;
    img.srcset = `${m.dataset.gp} 683w, ${m.dataset.g} 1366w`;
    img.alt = m.dataset.leg;
    document.getElementById('g-link').href = m.dataset.g;
    document.getElementById('g-leg').textContent = m.dataset.leg;
    document.querySelectorAll('button[data-g]').forEach((b) => b.removeAttribute('aria-current'));
    m.setAttribute('aria-current', 'true');
  });

  // Copiar IP dos servidores
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-copiar]');
    if (!b) return;
    const antigo = b.textContent;
    try {
      await navigator.clipboard.writeText(b.dataset.copiar);
      b.textContent = 'Copiado';
    } catch {
      b.textContent = 'Copie à mão';
    }
    setTimeout(() => { b.textContent = antigo; }, 1600);
  });

  // Vídeo do YouTube só carrega no clique (youtube-nocookie, sem rastreio antes disso)
  document.addEventListener('click', (e) => {
    const capa = e.target.closest('button[data-yt]');
    if (!capa) return;
    const id = capa.dataset.yt;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    f.title = capa.dataset.titulo || 'Vídeo do YouTube';
    f.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.loading = 'lazy';
    capa.replaceWith(f);
  });
}
