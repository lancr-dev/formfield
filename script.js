(() => {
  'use strict';

  const compositionLabels = new Map([
    ['spotlight', 'Spotlight'],
    ['editorial', 'Editorial'],
    ['gallery', 'Gallery'],
  ]);
  const paletteLabels = new Map([
    ['orchard', 'Orchard'],
    ['terracotta', 'Terracotta'],
    ['afterhours', 'After hours'],
  ]);

  const direction = { composition: 'spotlight', palette: 'orchard' };
  const reducedMotionQuery = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  );
  const flipAnimations = new WeakMap();

  function prefersReducedMotion() {
    return reducedMotionQuery.matches;
  }

  function getDirectionLabel() {
    return `${compositionLabels.get(direction.composition)} / ${paletteLabels.get(direction.palette)}`;
  }

  function focusSection(section) {
    if (!section.hasAttribute('tabindex')) {
      section.setAttribute('tabindex', '-1');
      section.addEventListener(
        'blur',
        () => section.removeAttribute('tabindex'),
        {
          once: true,
        },
      );
    }
    section.focus({ preventScroll: true });
  }

  function isPlainClick(event) {
    return (
      event.button === 0 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey
    );
  }

  function flipElements(
    elements,
    mutate,
    {
      duration = 420,
      easing = 'cubic-bezier(0.22, 1, 0.36, 1)',
      scale = true,
      enterOffset = 14,
    } = {},
  ) {
    const items = [...elements];
    if (
      !items.length ||
      prefersReducedMotion() ||
      typeof Element.prototype.animate !== 'function'
    ) {
      mutate();
      return;
    }

    const firstRects = new Map();
    for (const element of items) {
      const active = flipAnimations.get(element);
      if (active) {
        active.cancel();
        flipAnimations.delete(element);
      }
      if (!element.hidden) {
        const rect = element.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          firstRects.set(element, rect);
        }
      }
    }

    mutate();

    for (const element of items) {
      if (element.hidden) continue;
      const last = element.getBoundingClientRect();
      if (last.width === 0 || last.height === 0) continue;

      const first = firstRects.get(element);
      let animation;

      if (!first) {
        animation = element.animate(
          [
            {
              opacity: 0,
              transform: `translateY(${enterOffset}px) scale(0.97)`,
            },
            { opacity: 1, transform: 'none' },
          ],
          { duration: Math.round(duration * 0.85), easing },
        );
      } else {
        const dx = first.left - last.left;
        const dy = first.top - last.top;
        const sx = first.width / last.width;
        const sy = first.height / last.height;
        const moved = Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5;
        const resized =
          scale && (Math.abs(sx - 1) > 0.015 || Math.abs(sy - 1) > 0.015);

        if (!moved && !resized) continue;

        const fromTransform = resized
          ? `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`
          : `translate(${dx}px, ${dy}px)`;

        animation = element.animate(
          [
            { transform: fromTransform, transformOrigin: 'top left' },
            { transform: 'none', transformOrigin: 'top left' },
          ],
          { duration, easing },
        );
      }

      if (animation) {
        flipAnimations.set(element, animation);
        const clear = () => {
          if (flipAnimations.get(element) === animation) {
            flipAnimations.delete(element);
          }
        };
        animation.addEventListener('finish', clear, { once: true });
        animation.addEventListener('cancel', clear, { once: true });
      }
    }
  }

  function initScrollReveal() {
    const root = document.documentElement;
    const groups = [
      { selector: '.hero-grid > .tile', kind: 'tile', step: 70 },
      {
        selector: '.about-layout > .section-intro, .about-layout > .about-copy',
        kind: 'copy',
        step: 90,
      },
      { selector: '.principle-list > div', kind: 'copy', step: 80 },
      {
        selector: '#explore .section-heading, .explore-toolbar',
        kind: 'copy',
        step: 75,
      },
      { selector: '.concept-card', kind: 'tile', step: 90 },
      {
        selector:
          '#playground .section-heading, .playground-layout > *, .playground-footer',
        kind: 'copy',
        step: 80,
      },
      { selector: '#process .section-heading', kind: 'copy', step: 0 },
      { selector: '.process-list > li', kind: 'step', step: 85 },
      { selector: '.project-panel > *', kind: 'copy', step: 95 },
      { selector: '.faq > *', kind: 'copy', step: 90 },
    ];

    const items = [];
    for (const group of groups) {
      const nodes = [...document.querySelectorAll(group.selector)];
      nodes.forEach((item, index) => {
        item.classList.add('reveal-on-scroll');
        item.dataset.reveal = group.kind;
        item.style.setProperty('--reveal-delay', `${Math.min(index * group.step, 280)}ms`);
        items.push(item);
      });
    }

    if (!items.length) return;

    function revealAll() {
      for (const item of items) item.classList.add('is-visible');
    }

    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      revealAll();
      root.setAttribute('data-motion-ready', '');
      return;
    }

    const observer = new IntersectionObserver(
      (entries, currentObserver) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          currentObserver.unobserve(entry.target);
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -6% 0px' },
    );

    items.forEach((item) => observer.observe(item));
    root.setAttribute('data-motion-ready', '');

    reducedMotionQuery.addEventListener('change', (event) => {
      if (event.matches) {
        observer.disconnect();
        revealAll();
      }
    });
  }

  function initScrollMotion() {
    const scrubTargets = [
      ...document.querySelectorAll(
        '.hero-specimen, .hero-responsive, .preview-morrow, .preview-peel, .preview-still',
      ),
    ];
    const processSteps = [...document.querySelectorAll('.process-list > li')];
    const activeScrub = new Set();
    let framePending = false;

    function resetScrollVars() {
      for (const target of scrubTargets) {
        target.style.removeProperty('--scroll-p');
      }
    }

    function updateProcessHighlight() {
      if (!processSteps.length) return;
      const focusY = window.innerHeight * 0.44;
      let closest = null;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (const step of processSteps) {
        const rect = step.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
        const center = rect.top + rect.height * 0.5;
        const distance = Math.abs(center - focusY);
        if (distance < bestDistance) {
          bestDistance = distance;
          closest = step;
        }
      }

      for (const step of processSteps) {
        step.classList.toggle('is-active', step === closest);
      }
    }

    function updateScrollFrame() {
      framePending = false;
      updateProcessHighlight();

      if (prefersReducedMotion() || !activeScrub.size) return;
      const vh = window.innerHeight || 1;
      for (const target of activeScrub) {
        const rect = target.getBoundingClientRect();
        const center = rect.top + rect.height * 0.5;
        const normalized = Math.max(-1, Math.min(1, (vh * 0.5 - center) / (vh * 0.75)));
        target.style.setProperty('--scroll-p', normalized.toFixed(4));
      }
    }

    function scheduleUpdate() {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(updateScrollFrame);
    }

    if ('IntersectionObserver' in window) {
      const visibilityObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              activeScrub.add(entry.target);
            } else {
              activeScrub.delete(entry.target);
            }
          }
          scheduleUpdate();
        },
        { rootMargin: '12% 0px 12% 0px' },
      );

      for (const target of scrubTargets) visibilityObserver.observe(target);
    } else {
      for (const target of scrubTargets) activeScrub.add(target);
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    reducedMotionQuery.addEventListener('change', (event) => {
      if (event.matches) resetScrollVars();
      else scheduleUpdate();
    });

    scheduleUpdate();
  }

  function initTheme() {
    const root = document.documentElement;
    const buttons = [...document.querySelectorAll('[data-theme-toggle]')];
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const storageKey = 'form-and-field-theme';
    let preference = null;
    let transitionTimer = null;

    function validTheme(value) {
      return value === 'dark' || value === 'light' ? value : null;
    }

    try {
      preference = validTheme(window.localStorage.getItem(storageKey));
    } catch {
      preference = null;
    }

    function applyThemeState() {
      const theme = preference || (systemTheme.matches ? 'dark' : 'light');
      root.dataset.theme = theme;
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(theme === 'dark'));
        button.title =
          theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
        const label = button.querySelector('span');
        if (label) {
          label.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
        }
      }
      if (themeColor) {
        themeColor.content = theme === 'dark' ? '#101a15' : '#f7f5ec';
      }
    }

    function applyTheme(animate = false) {
      if (!animate || prefersReducedMotion()) {
        applyThemeState();
        return;
      }
      root.classList.add('theme-transitioning');
      applyThemeState();
      window.clearTimeout(transitionTimer);
      transitionTimer = window.setTimeout(() => {
        root.classList.remove('theme-transitioning');
      }, 260);
    }

    for (const button of buttons) {
      button.addEventListener('click', () => {
        preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(true);
        try {
          window.localStorage.setItem(storageKey, preference);
        } catch {
          return;
        }
      });
      button.hidden = false;
    }

    systemTheme.addEventListener('change', () => {
      if (!preference) applyTheme(true);
    });
    window.addEventListener('storage', (event) => {
      if (event.key === storageKey || event.key === null) {
        preference = validTheme(event.newValue);
        applyTheme(true);
      }
    });
    applyTheme(false);
  }

  function initNavigation() {
    const toggle = document.querySelector('[data-menu-toggle]');
    const navigation = document.getElementById('primary-navigation');
    const sidebar = document.getElementById('mobile-navigation');
    const closeButton = document.querySelector('[data-menu-close]');
    const header = document.querySelector('.site-header');
    const progressBar = document.querySelector('[data-scroll-progress]');
    const navIndicator = document.querySelector('[data-nav-indicator]');
    if (!toggle || !navigation || !sidebar || !closeButton || !header) return;

    const mobileViewport = window.matchMedia('(max-width: 55.999rem)');
    const links = [...navigation.querySelectorAll('a[href^="#"]')];
    const navLinks = links.filter((link) => !link.classList.contains('button'));
    const navigationHome = navigation.parentElement;
    let restoreMenuFocus = false;
    let hoveredNavLink = null;

    function syncMenuState() {
      toggle.setAttribute('aria-expanded', String(sidebar.open));
      toggle.setAttribute(
        'aria-label',
        sidebar.open ? 'Close navigation' : 'Open navigation',
      );
      document.documentElement.classList.toggle('sidebar-open', sidebar.open);
    }

    function positionNavIndicator(targetLink = null) {
      if (!navIndicator) return;
      const isDesktopNav =
        !mobileViewport.matches && navigationHome.contains(navigation);
      navigation.classList.toggle('has-nav-indicator', isDesktopNav);
      if (!isDesktopNav) {
        navIndicator.style.opacity = '0';
        return;
      }

      const activeLink =
        targetLink ||
        hoveredNavLink ||
        navLinks.find((link) => link.getAttribute('aria-current') === 'location');

      if (!activeLink) {
        navIndicator.style.opacity = '0';
        return;
      }

      const navRect = navigation.getBoundingClientRect();
      const linkRect = activeLink.getBoundingClientRect();
      navIndicator.style.width = `${linkRect.width}px`;
      navIndicator.style.transform = `translateX(${linkRect.left - navRect.left}px)`;
      navIndicator.style.opacity = '1';
    }

    for (const link of navLinks) {
      link.addEventListener('pointerenter', () => {
        hoveredNavLink = link;
        positionNavIndicator(link);
      });
      link.addEventListener('focus', () => {
        hoveredNavLink = link;
        positionNavIndicator(link);
      });
      link.addEventListener('blur', () => {
        if (hoveredNavLink === link) {
          hoveredNavLink = null;
          positionNavIndicator();
        }
      });
    }
    navigation.addEventListener('pointerleave', () => {
      hoveredNavLink = null;
      positionNavIndicator();
    });

    function closeSidebar(restoreFocus = true) {
      if (!sidebar.open) return;
      restoreMenuFocus = restoreFocus;
      sidebar.close();
      syncMenuState();
    }

    toggle.addEventListener('click', () => {
      if (!mobileViewport.matches) return;
      if (sidebar.open) {
        closeSidebar();
      } else {
        restoreMenuFocus = false;
        sidebar.showModal();
        syncMenuState();
      }
    });

    closeButton.addEventListener('click', () => closeSidebar());
    sidebar.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeSidebar();
    });
    sidebar.addEventListener('close', () => {
      if (sidebar.open) return;
      syncMenuState();
      if (restoreMenuFocus && mobileViewport.matches) {
        toggle.focus({ preventScroll: true });
      }
      restoreMenuFocus = false;
    });

    let pointerStartedOutside = false;
    function isOutsideSidebar(event) {
      const bounds = sidebar.getBoundingClientRect();
      return (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      );
    }
    sidebar.addEventListener('pointerdown', (event) => {
      pointerStartedOutside =
        event.target === sidebar && isOutsideSidebar(event);
    });
    sidebar.addEventListener('click', (event) => {
      if (
        pointerStartedOutside &&
        event.target === sidebar &&
        isOutsideSidebar(event)
      ) {
        closeSidebar();
      }
      pointerStartedOutside = false;
    });

    navigation.addEventListener('click', (event) => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || !isPlainClick(event)) return;

      const destination = document.getElementById(link.hash.slice(1));
      if (sidebar.open) {
        closeSidebar(false);
        if (destination) focusSection(destination);
      }
    });

    function placeNavigation() {
      const focused = document.activeElement;
      const focusInNavigation = navigation.contains(focused);
      const focusInSidebar = sidebar.contains(focused);
      closeSidebar(false);

      if (mobileViewport.matches) {
        sidebar.append(navigation);
        if (focusInNavigation) toggle.focus({ preventScroll: true });
      } else {
        navigationHome.append(navigation);
        if (focusInNavigation) {
          focused.focus({ preventScroll: true });
        } else if (focusInSidebar || focused === toggle) {
          links[0]?.focus({ preventScroll: true });
        }
      }
      syncMenuState();
      positionNavIndicator();
    }

    if (typeof sidebar.showModal === 'function') {
      toggle.hidden = false;
      placeNavigation();
      mobileViewport.addEventListener('change', placeNavigation);
    }

    const sections = [...document.querySelectorAll('main > section[id]')];
    let currentSection;
    let framePending = false;

    function updateScrollChrome() {
      const scrollY = window.scrollY || window.pageYOffset;
      header.classList.toggle('is-scrolled', scrollY > 20);

      if (progressBar) {
        const scrollable =
          document.documentElement.scrollHeight - window.innerHeight;
        const progress =
          scrollable > 0 ? Math.max(0, Math.min(1, scrollY / scrollable)) : 0;
        progressBar.style.setProperty('--scroll-progress', progress.toFixed(4));
      }
    }

    function updateCurrentSection() {
      framePending = false;
      updateScrollChrome();

      const readingLine = Math.max(
        header.getBoundingClientRect().height + 16,
        Math.min(window.innerHeight * 0.25, 200),
      );
      let sectionId = sections[0]?.id;

      for (const section of sections) {
        if (section.getBoundingClientRect().top > readingLine) break;
        sectionId = section.id;
      }

      if (sectionId === currentSection) return;
      currentSection = sectionId;
      for (const link of links) {
        if (link.hash === `#${sectionId}`) {
          link.setAttribute('aria-current', 'location');
        } else {
          link.removeAttribute('aria-current');
        }
      }
      positionNavIndicator();
    }

    function scheduleSectionUpdate() {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(updateCurrentSection);
    }

    window.addEventListener('scroll', scheduleSectionUpdate, { passive: true });
    window.addEventListener('resize', () => {
      scheduleSectionUpdate();
      positionNavIndicator();
    });
    window.addEventListener('pageshow', scheduleSectionUpdate);
    document.addEventListener('toggle', scheduleSectionUpdate, true);
    document.fonts?.ready?.then(() => positionNavIndicator());

    function updateHeaderHeight() {
      document.documentElement.style.setProperty(
        '--header-height',
        `${Math.ceil(header.getBoundingClientRect().height)}px`,
      );
      scheduleSectionUpdate();
      positionNavIndicator();
    }
    if ('ResizeObserver' in window) {
      new ResizeObserver(updateHeaderHeight).observe(header);
    } else {
      window.addEventListener('resize', updateHeaderHeight);
    }
    updateHeaderHeight();
    updateCurrentSection();
  }

  function initHeroSpecimen() {
    const grid = document.querySelector('[data-specimen-grid]');
    const shuffleButton = document.querySelector('[data-specimen-shuffle]');
    const status = document.querySelector('[data-specimen-status]');
    const glyphNode = document.querySelector('[data-specimen-glyph]');
    if (!grid || !shuffleButton) return;

    const cells = [...grid.querySelectorAll('[data-specimen-cell]')];
    const arrangements = [
      'Headline on top with featured visual',
      'Visual anchored right with headline below',
      'Notes on top with panoramic visual banner',
    ];
    const glyphs = ['Aa', 'Bb', 'Ff', 'Gg', '&'];
    let arrangementIndex = 0;
    let glyphIndex = 0;
    let citrusAngle = 0;
    let asteriskAngle = 0;

    function cycleArrangement() {
      arrangementIndex = (arrangementIndex + 1) % arrangements.length;
      flipElements(
        cells,
        () => {
          grid.dataset.arrangement = String(arrangementIndex);
        },
        { duration: 460 },
      );
      if (status) {
        status.textContent = `Specimen rearranged: ${arrangements[arrangementIndex]}.`;
      }
    }

    shuffleButton.addEventListener('click', cycleArrangement);
    shuffleButton.hidden = false;

    grid.addEventListener('click', (event) => {
      const cell = event.target.closest('[data-specimen-cell]');
      if (!cell) return;

      const type = cell.dataset.specimenCell;
      if (type === 'citrus') {
        const citrus = cell.querySelector('.citrus');
        if (citrus) {
          citrusAngle += 90;
          citrus.style.setProperty('--citrus-spin', `${citrusAngle}deg`);
        }
      } else if (type === 'word') {
        const asterisk = cell.querySelector('.specimen-asterisk');
        if (asterisk) {
          asteriskAngle += 60;
          asterisk.style.setProperty('--asterisk-spin', `${asteriskAngle}deg`);
        }
      } else if (type === 'type' && glyphNode) {
        glyphIndex = (glyphIndex + 1) % glyphs.length;
        glyphNode.textContent = glyphs[glyphIndex];
        if (
          !prefersReducedMotion() &&
          typeof glyphNode.animate === 'function'
        ) {
          glyphNode.animate(
            [
              { opacity: 0.4, transform: 'translateY(6px) scale(0.92)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          );
        }
      } else if (type === 'note') {
        cycleArrangement();
      }
    });
  }

  function initDetailsAccordion() {
    const detailsList = [...document.querySelectorAll('details')];
    if (!detailsList.length || typeof Element.prototype.animate !== 'function') {
      return;
    }

    const activeAnimations = new WeakMap();

    for (const details of detailsList) {
      const summary = details.querySelector(':scope > summary');
      const content = details.querySelector(':scope > div');
      if (!summary || !content) continue;

      summary.addEventListener('click', (event) => {
        if (prefersReducedMotion()) return;
        event.preventDefault();

        const running = activeAnimations.get(details);
        if (running) {
          running.cancel();
          activeAnimations.delete(details);
        }

        if (!details.open) {
          details.open = true;
          const endHeight = content.offsetHeight;
          const animation = content.animate(
            [
              { height: '0px', opacity: 0, paddingBottom: '0px' },
              {
                height: `${endHeight}px`,
                opacity: 1,
                paddingBottom: '1.25rem',
              },
            ],
            { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          );
          activeAnimations.set(details, animation);
          animation.addEventListener(
            'finish',
            () => {
              activeAnimations.delete(details);
              window.dispatchEvent(new Event('resize'));
            },
            { once: true },
          );
        } else {
          const startHeight = content.offsetHeight;
          const animation = content.animate(
            [
              {
                height: `${startHeight}px`,
                opacity: 1,
                paddingBottom: '1.25rem',
              },
              { height: '0px', opacity: 0, paddingBottom: '0px' },
            ],
            { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          );
          activeAnimations.set(details, animation);
          animation.addEventListener(
            'finish',
            () => {
              details.open = false;
              activeAnimations.delete(details);
              window.dispatchEvent(new Event('resize'));
            },
            { once: true },
          );
        }
      });
    }
  }

  function initGallery(onApplyPlaygroundDirection) {
    const filters = document.querySelector('[data-gallery-filters]');
    const grid = document.querySelector('[data-concept-grid]');
    const status = document.querySelector('[data-gallery-status]');
    if (!filters || !grid) return;

    const buttons = [...filters.querySelectorAll('button[data-filter]')];
    const cards = [...grid.querySelectorAll('[data-category]')];
    const tryButtons = [...grid.querySelectorAll('[data-load-direction]')];

    for (const button of buttons) {
      button.addEventListener('click', () => {
        const category = button.dataset.filter;
        let visibleCount = 0;

        flipElements(
          cards,
          () => {
            for (const card of cards) {
              const shouldHide =
                category !== 'all' && card.dataset.category !== category;
              card.hidden = shouldHide;
              if (!shouldHide) {
                card.classList.add('is-visible');
                visibleCount += 1;
              }
            }
            grid.dataset.filtered = visibleCount === 1 ? 'single' : 'all';
          },
          { duration: 420, scale: false },
        );

        for (const filter of buttons) {
          filter.setAttribute('aria-pressed', String(filter === button));
        }
        if (status) {
          status.textContent = `${visibleCount} ${visibleCount === 1 ? 'concept' : 'concepts'} shown. Filter: ${button.textContent.trim()}.`;
        }
      });
    }

    for (const trigger of tryButtons) {
      trigger.hidden = false;
      trigger.addEventListener('click', () => {
        const [composition, palette] = (
          trigger.dataset.loadDirection || ''
        ).split(':');
        if (composition && palette && onApplyPlaygroundDirection) {
          onApplyPlaygroundDirection(composition, palette);
        }
        const playground = document.getElementById('playground');
        if (playground) {
          playground.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          });
          focusSection(playground);
        }
      });
    }

    filters.hidden = false;
  }

  function initPlayground(onDirectionChange) {
    const controls = document.querySelector('[data-playground-controls]');
    const canvas = document.querySelector('[data-demo-grid]');
    const frame = document.querySelector('[data-canvas-frame]');
    const caption = document.querySelector('[data-canvas-caption]');
    const tip = document.querySelector('[data-canvas-tip]');
    const status = document.querySelector('[data-playground-status]');
    const canvasActions = document.querySelector('[data-canvas-actions]');
    const fallbackLabel = document.querySelector(
      '[data-canvas-fallback-label]',
    );
    const viewportButtons = [
      ...document.querySelectorAll('[data-canvas-viewport]'),
    ];
    const shuffleButton = document.querySelector('[data-shuffle-tiles]');
    if (!controls || !canvas) return () => {};

    const radios = [...controls.querySelectorAll('input[type="radio"]')];
    const initialTiles = [...canvas.querySelectorAll('[data-demo-tile]')];
    const tileNames = new Map([
      ['anchor', 'Main story tile'],
      ['art', 'Citrus artwork tile'],
      ['detail', 'Brand detail tile'],
      ['note', 'Closing note tile'],
    ]);
    let selectedTile = null;
    let draggedTile = null;
    let suppressNextClick = false;
    let currentViewport = 'desktop';

    function getTiles() {
      return [...canvas.querySelectorAll('[data-demo-tile]')];
    }

    function clearSelection() {
      if (!selectedTile) return;
      selectedTile.classList.remove('is-selected');
      selectedTile.setAttribute('aria-pressed', 'false');
      selectedTile = null;
    }

    function swapTiles(tileA, tileB, announce = true) {
      if (!tileA || !tileB || tileA === tileB) return;
      const tiles = getTiles();

      flipElements(
        tiles,
        () => {
          const placeholder = document.createComment('swap');
          tileA.before(placeholder);
          tileB.before(tileA);
          placeholder.replaceWith(tileB);
        },
        { duration: 420 },
      );

      clearSelection();
      if (announce && status) {
        const nameA = tileNames.get(tileA.dataset.demoTile) || 'Tile';
        const nameB = tileNames.get(tileB.dataset.demoTile) || 'Tile';
        status.textContent = `Swapped ${nameA} and ${nameB}.`;
      }
    }

    function readSelection(name, labels, fallback) {
      const selection = radios.find(
        (radio) => radio.name === name && radio.checked,
      );
      return labels.has(selection?.value) ? selection.value : fallback;
    }

    function updateCaption(announce = false) {
      const viewText = currentViewport === 'mobile' ? ' · Phone preview' : '';
      const description = `${compositionLabels.get(direction.composition)} composition · ${paletteLabels.get(direction.palette)} palette${viewText}`;
      if (caption) caption.textContent = description;
      if (announce && status) {
        status.textContent = `Canvas updated: ${description}.`;
      }
    }

    function render(announce = false) {
      const nextComposition = readSelection(
        'composition',
        compositionLabels,
        'spotlight',
      );
      const nextPalette = readSelection('palette', paletteLabels, 'orchard');
      const compositionChanged = direction.composition !== nextComposition;

      direction.composition = nextComposition;
      direction.palette = nextPalette;

      const applyState = () => {
        canvas.dataset.composition = direction.composition;
        canvas.dataset.palette = direction.palette;
      };

      if (announce && compositionChanged) {
        flipElements(getTiles(), applyState, { duration: 440 });
      } else {
        applyState();
      }

      updateCaption(announce);
      onDirectionChange();
    }

    function setViewport(nextViewport, announce = true) {
      if (!frame || currentViewport === nextViewport) return;
      currentViewport = nextViewport;
      flipElements(
        getTiles(),
        () => {
          frame.dataset.viewport = currentViewport;
        },
        { duration: 420 },
      );
      for (const button of viewportButtons) {
        button.setAttribute(
          'aria-pressed',
          String(button.dataset.canvasViewport === currentViewport),
        );
      }
      updateCaption(announce);
    }

    for (const tile of initialTiles) {
      const name = tileNames.get(tile.dataset.demoTile) || 'Bento tile';
      tile.setAttribute('draggable', 'true');
      tile.setAttribute('tabindex', '0');
      tile.setAttribute('role', 'button');
      tile.setAttribute('aria-pressed', 'false');
      tile.setAttribute(
        'aria-label',
        `${name}. Select or drag to swap compartment position.`,
      );

      tile.addEventListener('click', () => {
        if (suppressNextClick) {
          suppressNextClick = false;
          return;
        }
        if (selectedTile === tile) {
          clearSelection();
          if (status) status.textContent = 'Tile selection cleared.';
        } else if (selectedTile) {
          swapTiles(selectedTile, tile, true);
        } else {
          selectedTile = tile;
          tile.classList.add('is-selected');
          tile.setAttribute('aria-pressed', 'true');
          if (status) {
            status.textContent = `${name} selected. Choose another tile to swap positions, or press Escape to cancel.`;
          }
        }
      });

      tile.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          tile.click();
        } else if (event.key === 'Escape' && selectedTile) {
          clearSelection();
          if (status) status.textContent = 'Tile selection cleared.';
        }
      });

      tile.addEventListener('dragstart', (event) => {
        draggedTile = tile;
        clearSelection();
        tile.classList.add('is-dragging');
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', tile.dataset.demoTile || '');
        }
      });

      tile.addEventListener('dragend', () => {
        tile.classList.remove('is-dragging');
        for (const candidate of getTiles()) {
          candidate.classList.remove('is-drop-target');
        }
        draggedTile = null;
      });

      tile.addEventListener('dragover', (event) => {
        if (!draggedTile || draggedTile === tile) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        tile.classList.add('is-drop-target');
      });

      tile.addEventListener('dragleave', () => {
        tile.classList.remove('is-drop-target');
      });

      tile.addEventListener('drop', (event) => {
        if (!draggedTile || draggedTile === tile) return;
        event.preventDefault();
        tile.classList.remove('is-drop-target');
        suppressNextClick = true;
        swapTiles(draggedTile, tile, true);
      });
    }

    for (const button of viewportButtons) {
      button.addEventListener('click', () => {
        setViewport(button.dataset.canvasViewport || 'desktop', true);
      });
    }

    shuffleButton?.addEventListener('click', () => {
      clearSelection();
      const tiles = getTiles();
      const rotated = [...tiles.slice(1), tiles[0]];
      flipElements(
        tiles,
        () => {
          canvas.append(...rotated);
        },
        { duration: 440 },
      );
      if (status) {
        status.textContent = 'Canvas compartments shuffled into new slots.';
      }
    });

    controls.addEventListener('change', (event) => {
      if (radios.includes(event.target)) render(true);
    });

    controls
      .querySelector('[data-reset-playground]')
      ?.addEventListener('click', () => {
        clearSelection();
        for (const radio of radios) radio.checked = radio.defaultChecked;
        currentViewport = 'desktop';
        for (const button of viewportButtons) {
          button.setAttribute(
            'aria-pressed',
            String(button.dataset.canvasViewport === 'desktop'),
          );
        }
        flipElements(
          getTiles(),
          () => {
            if (frame) frame.dataset.viewport = 'desktop';
            canvas.append(...initialTiles);
            direction.composition = 'spotlight';
            direction.palette = 'orchard';
            canvas.dataset.composition = 'spotlight';
            canvas.dataset.palette = 'orchard';
          },
          { duration: 440 },
        );
        updateCaption(true);
        onDirectionChange();
      });

    function applyDirection(composition, palette) {
      let changed = false;
      for (const radio of radios) {
        if (radio.name === 'composition' && radio.value === composition) {
          if (!radio.checked) changed = true;
          radio.checked = true;
        } else if (radio.name === 'palette' && radio.value === palette) {
          if (!radio.checked) changed = true;
          radio.checked = true;
        }
      }
      render(changed || true);
    }

    render();
    controls.hidden = false;
    if (canvasActions) canvasActions.hidden = false;
    if (fallbackLabel) fallbackLabel.hidden = true;
    if (tip) tip.hidden = false;
    window.addEventListener('pageshow', () => render());
    return applyDirection;
  }

  function initProjectBrief() {
    const form = document.querySelector('[data-project-form]');
    const result = document.querySelector('[data-brief-result]');
    const summary = document.querySelector('[data-brief-summary]');
    const directionLabel = document.querySelector('[data-brief-direction]');
    const status = document.querySelector('[data-brief-status]');
    const downloadButton = document.querySelector('[data-download-brief]');
    const copyButton = document.querySelector('[data-copy-brief]');
    const editButton = document.querySelector('[data-edit-brief]');
    const charCount = document.querySelector('[data-char-count]');
    const heading = document.getElementById('brief-result-title');

    function syncDirectionLabel() {
      if (directionLabel) directionLabel.textContent = getDirectionLabel();
    }

    if (
      !form ||
      !result ||
      !summary ||
      !downloadButton ||
      !editButton ||
      !heading ||
      !status
    ) {
      return syncDirectionLabel;
    }

    const brand = form.elements.namedItem('brandName');
    const projectType = form.elements.namedItem('projectType');
    const goal = form.elements.namedItem('projectGoal');
    if (!brand || !projectType || !goal) return syncDirectionLabel;

    const fields = [brand, projectType, goal];
    const allowedTypes = new Set(
      [...projectType.options].map((option) => option.value).filter(Boolean),
    );
    const errors = new Map();
    let brief = null;
    let downloadUrl = null;
    let downloadTimer = null;
    let copyTimer = null;

    function updateCharCount() {
      if (!charCount) return;
      charCount.textContent = `${goal.value.length} / ${goal.maxLength} characters`;
    }
    if (charCount) {
      charCount.hidden = false;
      updateCharCount();
    }

    function validateField(field) {
      field.setCustomValidity('');
      if (field === brand && !field.value.trim()) {
        field.setCustomValidity('Please enter a brand name or working title.');
      } else if (field === projectType && !allowedTypes.has(field.value)) {
        field.setCustomValidity('Please choose a website type.');
      } else if (field.maxLength > 0 && field.value.length > field.maxLength) {
        field.setCustomValidity(
          `Please use ${field.maxLength} characters or fewer.`,
        );
      }
    }

    function showFieldError(field) {
      const error = errors.get(field);
      const invalid = !field.validity.valid;
      field.setAttribute('aria-invalid', String(invalid));
      error.textContent = invalid ? field.validationMessage : '';
      error.hidden = !invalid;
    }

    for (const field of fields) {
      const hint = field.parentElement.querySelector(
        '.field-hint:not([data-char-count])',
      );
      const descriptions = (field.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter(Boolean);
      if (hint) {
        if (!hint.id) hint.id = `${field.id}-hint`;
        descriptions.push(hint.id);
      }

      const error = document.createElement('p');
      error.className = 'field-hint';
      error.id = `${field.id}-error`;
      error.hidden = true;
      field.parentElement.append(error);
      descriptions.push(error.id);
      field.setAttribute(
        'aria-describedby',
        [...new Set(descriptions)].join(' '),
      );
      errors.set(field, error);

      field.addEventListener('invalid', () => showFieldError(field));
      function handleEdit() {
        validateField(field);
        if (field.hasAttribute('aria-invalid')) showFieldError(field);
        if (field === goal) updateCharCount();
        status.textContent = '';
      }
      field.addEventListener('input', handleEdit);
      field.addEventListener('change', handleEdit);
    }

    function getBriefEntries() {
      return [
        ['Brand or project', brief.brandName],
        ['Website type', brief.projectType],
        ['Visitor goal', brief.projectGoal || 'To be discussed'],
        ['Composition', compositionLabels.get(direction.composition)],
        ['Color palette', paletteLabels.get(direction.palette)],
      ];
    }

    function formatBriefText() {
      return [
        'FORM & FIELD — PROJECT BRIEF',
        '',
        ...getBriefEntries().map(([label, value]) => `${label}: ${value}`),
        '',
        'Created with the Form & Field bento showcase.',
        'A starting point for a project conversation, not a submitted inquiry.',
        '',
      ].join('\r\n');
    }

    function renderSummary() {
      const fragment = document.createDocumentFragment();
      for (const [label, value] of getBriefEntries()) {
        const row = document.createElement('div');
        const term = document.createElement('dt');
        const description = document.createElement('dd');
        term.textContent = label;
        description.textContent = value;
        row.append(term, description);
        fragment.append(row);
      }
      summary.replaceChildren(fragment);
    }

    function syncDirection() {
      syncDirectionLabel();
      if (brief) renderSummary();
    }

    function showForm() {
      form.hidden = false;
      result.hidden = true;
      result.classList.remove('is-entering');
      status.textContent = '';
      syncDirectionLabel();
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      for (const field of fields) {
        validateField(field);
        showFieldError(field);
      }
      if (!form.reportValidity()) {
        status.textContent =
          'Please check the highlighted fields. Your answers are still here.';
        return;
      }

      brief = {
        brandName: brand.value.trim(),
        projectType: projectType.value,
        projectGoal: goal.value.trim(),
      };
      renderSummary();
      result.hidden = false;
      result.classList.remove('is-entering');
      window.requestAnimationFrame(() => result.classList.add('is-entering'));
      form.hidden = true;
      status.textContent =
        'Your brief is ready to download or copy. Nothing has been sent.';
      heading.focus();
    });

    editButton.addEventListener('click', () => {
      showForm();
      brand.focus();
    });

    const conceptTypes = new Map([
      ['creative', 'Creative portfolio'],
      ['product', 'Product or brand launch'],
      ['local', 'Local business'],
    ]);

    for (const link of document.querySelectorAll(
      '[data-category] a[href="#your-project"]',
    )) {
      link.addEventListener('click', (event) => {
        if (!isPlainClick(event)) return;
        const type = conceptTypes.get(
          link.closest('[data-category]').dataset.category,
        );
        if (!type || !allowedTypes.has(type)) return;
        showForm();
        projectType.value = type;
        validateField(projectType);
        showFieldError(projectType);
        projectType.classList.remove('is-prefilled');
        window.requestAnimationFrame(() => {
          projectType.classList.add('is-prefilled');
          window.setTimeout(
            () => projectType.classList.remove('is-prefilled'),
            950,
          );
        });
        brand.focus({ preventScroll: true });
      });
    }

    copyButton?.addEventListener('click', async () => {
      if (!brief) return;
      const text = formatBriefText();
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const fallbackArea = document.createElement('textarea');
          fallbackArea.value = text;
          fallbackArea.setAttribute('readonly', '');
          fallbackArea.style.position = 'fixed';
          fallbackArea.style.opacity = '0';
          document.body.append(fallbackArea);
          fallbackArea.select();
          document.execCommand('copy');
          fallbackArea.remove();
        }
        copyButton.textContent = 'Copied ✓';
        status.textContent = 'Project brief copied to your clipboard.';
        window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => {
          copyButton.textContent = 'Copy text';
        }, 2200);
      } catch {
        status.textContent =
          'Could not copy automatically. You can select the brief above or download the file.';
      }
    });

    function releaseDownload() {
      window.clearTimeout(downloadTimer);
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
      downloadUrl = null;
      downloadTimer = null;
    }

    downloadButton.addEventListener('click', () => {
      if (!brief) return;
      const link = document.createElement('a');
      try {
        releaseDownload();
        const content = formatBriefText();
        const filename =
          brief.brandName
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 60)
            .replace(/^-+|-+$/g, '') || 'your-project';

        downloadUrl = URL.createObjectURL(
          new Blob(['\uFEFF', content], {
            type: 'text/plain;charset=utf-8',
          }),
        );
        link.href = downloadUrl;
        link.download = `form-and-field-${filename}-brief.txt`;
        link.hidden = true;
        document.body.append(link);
        link.click();
        status.textContent =
          'Download requested. If no file appears, you can copy the brief above.';
        downloadTimer = window.setTimeout(releaseDownload, 30000);
      } catch {
        releaseDownload();
        status.textContent =
          'The download could not start. Your brief is still above; you can select and copy it.';
      } finally {
        link.remove();
      }
    });

    window.addEventListener('pagehide', releaseDownload);
    form.noValidate = true;
    syncDirection();
    form.hidden = false;
    return syncDirection;
  }

  initTheme();
  initNavigation();
  initScrollReveal();
  initScrollMotion();
  initHeroSpecimen();
  initDetailsAccordion();
  const syncBriefDirection = initProjectBrief();
  const applyPlaygroundDirection = initPlayground(syncBriefDirection);
  initGallery(applyPlaygroundDirection);

  for (const year of document.querySelectorAll('[data-current-year]')) {
    year.textContent = String(new Date().getFullYear());
  }
})();
