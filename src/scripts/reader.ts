const root = document.querySelector<HTMLElement>('[data-reader-root]');

if (root && !root.dataset.readerReady) {
  root.dataset.readerReady = 'true';
  initReader(root);
}

function initReader(root: HTMLElement) {
  const zh = root.dataset.lang !== 'en';
  const prose = root.querySelector<HTMLElement>('[data-reader-prose]');
  const headerH = () =>
    parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 68;

  /* 1. Reading progress + scroll-spy TOC */
  const progressBars = root.querySelectorAll<HTMLElement>('[data-reader-progress], [data-reader-progress-mini]');
  const progressText = root.querySelector<HTMLElement>('[data-reader-progress-text]');
  const aside = root.querySelector<HTMLElement>('.reader-aside-inner');
  const headings = prose
    ? Array.from(prose.querySelectorAll<HTMLHeadingElement>('h2[id], h3[id]')).filter(
        h => h.id !== 'footnote-label' && h.id !== 'footnotes',
      )
    : [];
  const tocLinks = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-reader-toc-link]'));
  let activeId = '';
  let ticking = false;

  function updateScroll() {
    ticking = false;
    if (!prose) return;
    const start = prose.getBoundingClientRect().top + window.scrollY - headerH() - 24;
    const end = prose.getBoundingClientRect().bottom + window.scrollY - window.innerHeight * 0.80;
    const span = Math.max(1, end - start);
    const ratio = Math.min(1, Math.max(0, (window.scrollY - start) / span));
    progressBars.forEach(bar => {
      bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    });
    if (progressText) progressText.textContent = `${Math.round(ratio * 100)}%`;

    const line = headerH() + 36;
    let current = '';
    for (const h of headings) {
      if (h.getBoundingClientRect().top <= line) current = h.id;
      else break;
    }
    if (current !== activeId) {
      activeId = current;
      tocLinks.forEach(link => {
        const match = link.dataset.readerTocLink === current;
        if (match) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
      if (current && aside && aside.offsetParent !== null) {
        const activeLink = aside.querySelector<HTMLElement>(`[data-reader-toc-link="${CSS.escape(current)}"]`);
        if (activeLink) {
          const box = aside.getBoundingClientRect();
          const item = activeLink.getBoundingClientRect();
          if (item.top < box.top + 48 || item.bottom > box.bottom - 48) {
            aside.scrollTop += item.top - box.top - box.height / 3;
          }
        }
      }
    }
  }

  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateScroll);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  updateScroll();

  root.querySelectorAll<HTMLAnchorElement>('[data-reader-toc-mobile] a').forEach(link => {
    link.addEventListener('click', () => {
      const details = link.closest<HTMLDetailsElement>('details');
      if (details?.open) details.open = false;
    });
  });

  /* Screen-reader status announcer */
  const live = root.querySelector<HTMLElement>('[data-reader-status]');
  const announce = (msg: string) => {
    if (live) live.textContent = msg;
  };

  /* 2. Heading anchor links & footnote target highlight */
  if (prose) {
    for (const h of headings) {
      const a = document.createElement('a');
      a.className = 'reader-anchor';
      a.href = `#${encodeURIComponent(h.id)}`;
      a.setAttribute('aria-label', zh ? `链接到本节：${h.textContent}` : `Link to section: ${h.textContent}`);
      a.textContent = '#';
      h.appendChild(a);
    }
  }

  let flashTimer = 0;
  root.addEventListener('click', event => {
    const target = event.target as Element | null;
    const ref = target?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!ref || !prose || !ref.matches('[data-footnote-ref],[data-footnote-backref]')) return;
    const dest = document.getElementById(decodeURIComponent(ref.hash.slice(1)));
    if (!dest) return;
    const box = dest.closest<HTMLElement>('li[id]') ?? dest.closest<HTMLElement>('sup') ?? dest;
    window.clearTimeout(flashTimer);
    prose.querySelectorAll('.reader-flash').forEach(el => el.classList.remove('reader-flash'));
    box.classList.add('reader-flash');
    flashTimer = window.setTimeout(() => box.classList.remove('reader-flash'), 2000);
  });

  /* 3. Code blocks: toolbar + copy button */
  if (prose) {
    const blocks = Array.from(prose.querySelectorAll<HTMLPreElement>('pre')).filter(pre => {
      return !pre.closest('.reader-code');
    });

    for (const pre of blocks) {
      const code = pre.querySelector('code');
      if (!code) continue;
      const langClass = Array.from(code.classList).find(c => c.startsWith('language-'));
      const langName = (pre.dataset.language || (langClass ? langClass.slice(9) : '') || 'text').trim();

      const wrap = document.createElement('div');
      wrap.className = 'reader-code';
      const bar = document.createElement('div');
      bar.className = 'reader-code-bar';
      const langLabel = document.createElement('span');
      langLabel.className = 'reader-code-lang';
      langLabel.textContent = langName;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'reader-copy';
      const label = document.createElement('span');
      label.textContent = zh ? '复制' : 'Copy';
      btn.appendChild(label);
      btn.addEventListener('click', async () => {
        const text = code.textContent ?? '';
        const ok = await copyText(text);
        label.textContent = ok ? (zh ? '已复制' : 'Copied') : zh ? '复制失败' : 'Failed';
        btn.dataset.copied = ok ? 'true' : 'false';
        announce(ok ? (zh ? '代码已复制到剪贴板' : 'Code copied to clipboard') : label.textContent);
        window.setTimeout(() => {
          label.textContent = zh ? '复制' : 'Copy';
          delete btn.dataset.copied;
        }, 1800);
      });
      bar.append(langLabel, btn);
      pre.before(wrap);
      wrap.append(bar, pre);
    }
  }

  /* 4. Image lightbox (native <dialog>) */
  const dialog = root.querySelector<HTMLDialogElement>('[data-reader-lightbox]');
  if (dialog && prose) {
    const lightboxImg = dialog.querySelector<HTMLImageElement>('[data-lightbox-image]')!;
    const caption = dialog.querySelector<HTMLElement>('[data-lightbox-caption]')!;
    const count = dialog.querySelector<HTMLElement>('[data-lightbox-count]')!;
    const prevBtn = dialog.querySelector<HTMLButtonElement>('[data-lightbox-prev]')!;
    const nextBtn = dialog.querySelector<HTMLButtonElement>('[data-lightbox-next]')!;
    const closeBtn = dialog.querySelector<HTMLButtonElement>('[data-lightbox-close]')!;

    const items: { src: string; alt: string; caption: string; el: HTMLElement }[] = [];
    const coverImg = root.querySelector<HTMLImageElement>('[data-reader-cover] img');
    if (coverImg) items.push({ src: coverImg.src, alt: coverImg.alt, caption: '', el: coverImg });
    for (const img of Array.from(prose.querySelectorAll<HTMLImageElement>('img'))) {
      const link = img.closest('a');
      if (link && !/\.(webp|png|jpe?g|gif|avif|svg)(\?.*)?$/i.test(link.getAttribute('href') ?? '')) continue;
      const figureCap = img.closest('figure')?.querySelector('figcaption')?.textContent?.trim() ?? '';
      items.push({ src: img.currentSrc || img.src, alt: img.alt, caption: figureCap, el: img });
    }

    let currentIndex = 0;
    const showItem = (idx: number) => {
      if (!items.length) return;
      currentIndex = (idx + items.length) % items.length;
      const item = items[currentIndex];
      lightboxImg.src = item.src;
      lightboxImg.alt = item.alt;
      caption.textContent = item.caption || item.alt;
      caption.hidden = !(item.caption || item.alt);
      count.textContent = items.length > 1 ? `${currentIndex + 1} / ${items.length}` : '';
      const single = items.length <= 1;
      prevBtn.disabled = single;
      nextBtn.disabled = single;
    };
    const openAt = (idx: number) => {
      showItem(idx);
      if (!dialog.open) dialog.showModal();
    };

    items.forEach((item, idx) => {
      const { el } = item;
      if (!el.closest('a')) {
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', zh ? `查看大图：${item.alt || '插图'}` : `Open image viewer: ${item.alt || 'illustration'}`);
      }
      el.addEventListener('click', event => {
        event.preventDefault();
        openAt(idx);
      });
      el.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openAt(idx);
        }
      });
    });

    closeBtn.addEventListener('click', () => dialog.close());
    prevBtn.addEventListener('click', () => showItem(currentIndex - 1));
    nextBtn.addEventListener('click', () => showItem(currentIndex + 1));
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        showItem(currentIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        showItem(currentIndex + 1);
      }
    });
  }

}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
