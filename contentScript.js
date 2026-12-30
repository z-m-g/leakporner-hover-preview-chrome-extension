(function() {
  'use strict';

  // Provider configurations
  const PROVIDERS = {
    lulustream: {
      // The service moved to luluvids.top; pages still mix both hostnames.
      pattern: /^https?:\/\/(?:lulustream\.com|luluvids\.top)\/e\/([a-zA-Z0-9]+)/,
      getSpriteUrl: (id) => `https://img.lulustream.co/${id}_xt.jpg`,
      // The image host has already changed several times. When it fails, the sheet
      // is located through the embed page instead. lulustream.com redirects to a
      // dead domain, so that page is always read from luluvids.top.
      getSpritePageUrl: (id) => `https://luluvids.top/e/${id}`,
      findSheets: (html) => {
        const spriteUrl = extractStorageSpriteUrl(html);
        return spriteUrl ? [{ spriteUrl }] : [];
      },
      // Every cell of this sheet is drawn with a 1px white border, which JPEG
      // compression bleeds one pixel further in.
      cellInset: 2,
      cols: 4,
      rows: 4,
      frames: 16
    },
    // bysezoxexe (img-place.com) is intentionally not supported: the host added
    // anti-bot protection that blocks these sprite requests. Do not re-add it.
    cdnstream: {
      pattern: /^https?:\/\/cdnstream\.top\/e\/([a-zA-Z0-9]+)/,
      getSpriteUrl: (id) => `https://pixoraa.cc/${id}0000.jpg`,
      // The 10x10 sprite is stretched/deformed, use _xt.jpg to get correct aspect ratio
      getPreviewUrl: (id) => `https://pixoraa.cc/${id}_xt.jpg`,
      cols: 10,
      rows: 10,
      frames: 100,
      previewCols: 2,
      previewRows: 2
    },
    cdnvids: {
      pattern: /^https?:\/\/cdnvids\.top\/embed\/([a-zA-Z0-9]+)/,
      getSpriteUrl: (id) => `https://pixibay.cc/${id}0000.jpg`,
      // The 10x10 sprite is stretched/deformed, use _xt.jpg to get correct aspect ratio
      getPreviewUrl: (id) => `https://pixibay.cc/${id}_xt.jpg`,
      cols: 10,
      rows: 10,
      frames: 100,
      previewCols: 2,
      previewRows: 2
    },
    // Mirror of cdnvids: different embed host, same IDs and same pixibay.cc sprites.
    morencius: {
      pattern: /^https?:\/\/morencius\.com\/embed\/([a-zA-Z0-9]+)/,
      getSpriteUrl: (id) => `https://pixibay.cc/${id}0000.jpg`,
      getPreviewUrl: (id) => `https://pixibay.cc/${id}_xt.jpg`,
      cols: 10,
      rows: 10,
      frames: 100,
      previewCols: 2,
      previewRows: 2
    },
    hgcloud: {
      pattern: /^https?:\/\/hgcloud\.to\/e\/([a-zA-Z0-9]+)/,
      getSpriteUrl: (id) => `https://huntrexus.com/${id}0000.jpg`,
      // Same URL scheme as cdnstream/cdnvids, so assume the same deformed 10x10
      // sprite and use _xt.jpg for the correct aspect ratio.
      getPreviewUrl: (id) => `https://huntrexus.com/${id}_xt.jpg`,
      cols: 10,
      rows: 10,
      frames: 100,
      previewCols: 2,
      previewRows: 2
    },
    // img.freeimagecdn.net is referer-gated by Cloudflare: it answers 403 unless the
    // Referer is an abyssplayer host, so rules.json rewrites that header for both
    // providers below. Without it neither of them can ever load a sprite.
    shorticu: {
      pattern: /^https?:\/\/short\.icu\/([A-Za-z0-9_-]+)/,
      getSpriteUrl: (id) => `https://img.freeimagecdn.net/image/${id}/0.jpg`,
      cols: 6,
      rows: 5,
      frames: 30
    },
    // Same image backend as short.icu, and by far the most common embed on the site.
    // Its sprites are missing far more often than they exist, so it is marked as a
    // last resort: only requested once every other provider has come up empty.
    // Note the id charset: abyssplayer ids contain '-' and '_'.
    abyssplayer: {
      pattern: /^https?:\/\/(?:player\.)?abyssplayer\.com\/([A-Za-z0-9_-]+)/,
      getSpriteUrl: (id) => `https://img.freeimagecdn.net/image/${id}/0.jpg`,
      cols: 6,
      rows: 5,
      frames: 30,
      lastResort: true
    },
    // The providers below only have small sheets. They are what is left for the
    // many videos that none of the providers above carries.
    embedorigin: {
      pattern: /^https?:\/\/embedorigin\.cc\/e\/([a-zA-Z0-9]+)/,
      getSpriteUrl: (id) => `https://img.streamorigin.cc/img/${id}/splash3.jpg`,
      // Cells are separated, and the sheet framed, by 4px black bands
      cellInset: 5,
      cols: 3,
      rows: 3,
      frames: 9
    },
    // DoodStream. The sheets are named after a file code that only its embed
    // page gives. That page names the VTT of the player's own thumbnail track:
    // 36 cues of 200x112 in imgds.net/slides/<code>.jpg.
    doodstream: {
      pattern: /^https?:\/\/my3cloud\.com\/e\/([a-zA-Z0-9]+)/,
      getSpritePageUrl: (id) => `https://my3cloud.com/e/${id}`,
      findSheets: (html) => {
        const match = html.match(/get_slides\/\d+\/([a-z0-9]+)\.jpg/);
        if (!match) return [];
        // The poster is itself a 4x4 sheet with the real aspect ratio. It serves
        // as ratio reference for the deformed slides, and replaces them while
        // they do not exist yet, which is the case for recent videos.
        const splashUrl = `https://imgds.net/splash/${match[1]}.jpg`;
        return [
          {
            spriteUrl: `https://imgds.net/slides/${match[1]}.jpg`,
            previewUrl: splashUrl,
            previewCols: 4,
            previewRows: 4
          },
          {
            spriteUrl: splashUrl,
            previewUrl: null,
            cellInset: 2,
            cols: 4,
            rows: 4,
            frames: 16,
            provisional: true
          }
        ];
      },
      cols: 6,
      rows: 6,
      frames: 36
    },
    vidara: {
      pattern: /^https?:\/\/vidara\.(?:to|so)\/e\/([a-zA-Z0-9]+)/,
      getSpritePageUrl: (id, embedUrl) => embedUrl,
      findSheets: (html) => {
        const match = html.match(
          /property="og:image" content="(https:\/\/[a-zA-Z0-9.-]+\/thumbnail\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.jpg)"/);
        return match ? [{ spriteUrl: match[1] }] : [];
      },
      cols: 3,
      rows: 3,
      frames: 9
    },
    streamtape: {
      pattern: /^https?:\/\/streamtape\.com\/e\/([a-zA-Z0-9]+)/,
      getSpritePageUrl: (id) => `https://streamtape.com/e/${id}`,
      findSheets: (html) => {
        const match = html.match(
          /https:\/\/thumb\.tapecontent\.net\/thumb\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.jpg/);
        return match ? [{ spriteUrl: match[0] }] : [];
      },
      // Cells are separated by 5px grey bands
      cellInset: 4,
      cols: 3,
      rows: 3,
      frames: 9
    }
  };

  // Some hosts answer a missing sprite with a generic 320x240 placeholder instead
  // of a 404. Laid out as a grid it produces a garbled preview, so sheets whose
  // cells are far too small to be real trickplay frames are rejected.
  const MIN_FRAME_WIDTH = 48;
  const MIN_FRAME_HEIGHT = 27;

  // A sprite host that never answers must not hold the hover open forever. The
  // sheet of a recent video can take many seconds the first time anyone asks for
  // it, until the host has it in cache: giving up early would lose the preview.
  const SHEET_TIMEOUT_MS = 20000;
  // The ratio reference is small, and the sheet can be shown without it
  const PREVIEW_TIMEOUT_MS = 8000;

  // Thumbnails the pointer merely crosses must not trigger a single request.
  const HOVER_DELAY_MS = 250;

  // No provider has richer sheets, so the search stops as soon as one loads.
  const BEST_FRAMES = 100;

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  // How long each kind of search result is trusted
  const FOUND_TTL_MS = 7 * 24 * HOUR;
  // A sheet kept only because a richer one could not be checked at that moment
  const FALLBACK_TTL_MS = HOUR;
  // A sheet standing in for a richer one that its host has not generated yet
  const PROVISIONAL_TTL_MS = 24 * HOUR;
  const MISS_TTL_MS = 6 * HOUR;
  const UNKNOWN_TTL_MS = 2 * MINUTE;
  // The nonce read from a detail page expires, so old pages are read again
  const PAGE_TTL_MS = HOUR;

  // Prefix of the persisted results in chrome.storage.local (pruned by background.js)
  const STORAGE_PREFIX = 'preview:';

  // Searches by detail page URL. An interrupted search keeps what it has learned
  // and resumes where it stopped the next time its thumbnail is hovered.
  const searches = new Map();

  // Current hover state
  let currentArticle = null;
  let currentOverlay = null;
  let currentLoader = null;
  let rafId = null;
  // Identifies the active hover: results from an abandoned one are discarded.
  let hoverToken = 0;

  // User settings
  let maxFrames = 100;

  // Load user settings
  chrome.storage.sync.get({ maxFrames: 100 }, (data) => {
    maxFrames = data.maxFrames;
  });

  // Listen for setting changes
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.maxFrames) {
      maxFrames = changes.maxFrames.newValue;
    }
  });

  /**
   * Parse embed URL and return sprite info if provider is supported
   */
  function parseEmbedUrl(embedUrl) {
    for (const [providerName, config] of Object.entries(PROVIDERS)) {
      const match = embedUrl.match(config.pattern);
      if (match && match[1]) {
        const result = {
          provider: providerName,
          id: match[1],
          // Absent when the sheet can only be located through the embed page
          spriteUrl: config.getSpriteUrl ? config.getSpriteUrl(match[1]) : null,
          cols: config.cols,
          rows: config.rows,
          frames: config.frames
        };
        if (config.lastResort) result.lastResort = true;
        if (config.cellInset) result.cellInset = config.cellInset;
        if (config.getSpritePageUrl) {
          result.spritePageUrl = config.getSpritePageUrl(match[1], match[0]);
        }

        // Add preview info for providers with deformed sprites
        if (config.getPreviewUrl) {
          result.previewUrl = config.getPreviewUrl(match[1]);
          result.previewCols = config.previewCols;
          result.previewRows = config.previewRows;
        }
        return result;
      }
    }
    return null;
  }

  /**
   * Send a request to the service worker, which performs it without CORS limits.
   * Rejects with the HTTP status when there is one.
   */
  function askBackground(message) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else if (response && response.success) {
          resolve(response);
        } else {
          const error = new Error(response?.error || 'Unknown error');
          error.status = response?.status;
          reject(error);
        }
      });
    });
  }

  /**
   * Shuffle an array in place, so no host is always the first one asked
   */
  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  /**
   * Read a detail page and list its video sources, in random order. Throws when
   * the sources cannot be read.
   *
   * The site no longer writes the embeds in the page: each tab only carries a
   * player key, and its own player script trades that key for the embed URL at
   * the endpoint named in the inline `kauCfg` object. Tabs that still carry a
   * data-embed attribute (the former markup) are read directly.
   */
  async function readDetailPage(detailUrl) {
    const { html } = await askBackground({ type: 'fetch', url: detailUrl });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const spans = Array.from(doc.querySelectorAll('span.change-video'));
    const page = { readAt: Date.now(), hasPlayers: spans.length > 0 };

    const inline = spans.filter((span) => span.hasAttribute('data-embed'));
    if (inline.length) {
      page.sources = shuffle(inline.map((span) => ({ embedUrl: span.getAttribute('data-embed') || '' })));
      return page;
    }

    const players = spans.map((span) => span.getAttribute('data-player')).filter(Boolean);
    page.sources = shuffle(players.map((player) => ({ player })));
    if (!players.length) return page;

    page.postId = doc.querySelector('#kauvideo[data-post-id]')?.getAttribute('data-post-id');
    const configSource = html.match(/kauCfg\s*=\s*(\{[^;]*?\})\s*;/);
    const config = configSource ? JSON.parse(configSource[1]) : {};
    if (!page.postId || !config.api || !config.nonce) {
      throw new Error('Unreadable player config');
    }
    page.api = config.api;
    page.nonce = config.nonce;
    return page;
  }

  /**
   * Get detail URL from article element
   */
  function getDetailUrl(article) {
    const link = article.querySelector('a[href]');
    if (!link) return null;

    const href = link.getAttribute('href');
    if (!href) return null;

    // Resolve relative URLs
    try {
      return new URL(href, location.origin).href;
    } catch {
      return null;
    }
  }

  /**
   * Find the thumbnail element inside article
   */
  function findThumbnail(article) {
    // Try to find an img first
    const img = article.querySelector('img');
    if (img) return img;

    // Fallback to any element with background-image
    const thumbContainer = article.querySelector('.thumb, .thumbnail, [class*="thumb"]');
    return thumbContainer || article;
  }

  /**
   * Parse duration string (MM:SS or HH:MM:SS) to seconds
   */
  function parseDuration(durationStr) {
    if (!durationStr) return 0;
    const parts = durationStr.trim().split(':').map(Number);
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 0;
  }

  /**
   * Format seconds to MM:SS or HH:MM:SS
   */
  function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  /**
   * Get duration from article element
   */
  function getDuration(article) {
    const durationEl = article.querySelector('.post-thumbnail .duration');
    if (!durationEl) return 0;
    // Extract text, removing any icon text
    const text = durationEl.textContent.replace(/[^\d:]/g, '');
    return parseDuration(text);
  }

  /**
   * Load an image and get its dimensions
   */
  function loadSpriteImage(url, timeout) {
    return new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => {
        img.onload = img.onerror = null;
        img.src = '';
        resolve({ status: 'timeout' });
      }, timeout);
      img.onload = () => {
        clearTimeout(timer);
        resolve({ status: 'ok', width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve({ status: 'error' });
      };
      img.src = url;
    });
  }

  /**
   * Calculate overlay dimensions respecting sprite frame aspect ratio
   */
  function calculateOverlayDimensions(spriteInfo, spriteDimensions, containerWidth, containerHeight) {
    // Calculate single frame dimensions from sprite
    const frameWidth = spriteDimensions.width / spriteInfo.cols;
    const frameHeight = spriteDimensions.height / spriteInfo.rows;
    const frameRatio = frameWidth / frameHeight;
    const containerRatio = containerWidth / containerHeight;

    let overlayWidth, overlayHeight, offsetX, offsetY;

    if (Math.abs(frameRatio / containerRatio - 1) < 0.03) {
      // Ratios are close enough, fill the container: a stretch this small is
      // invisible, unlike the hairline bars it replaces
      overlayWidth = containerWidth;
      overlayHeight = containerHeight;
      offsetX = 0;
      offsetY = 0;
    } else if (frameRatio > containerRatio) {
      // Frame is wider than container - fit width, center vertically
      overlayWidth = containerWidth;
      overlayHeight = containerWidth / frameRatio;
      offsetX = 0;
      offsetY = (containerHeight - overlayHeight) / 2;
    } else {
      // Frame is taller than container (portrait) - fit height, center horizontally
      overlayHeight = containerHeight;
      overlayWidth = containerHeight * frameRatio;
      offsetX = (containerWidth - overlayWidth) / 2;
      offsetY = 0;
    }

    return { overlayWidth, overlayHeight, offsetX, offsetY };
  }

  /**
   * Hide the border some sheets draw around each cell: clip `cellInset` sheet
   * pixels off every side of the frame, then scale what is left back up so it
   * still fills the same box. Needs the sheet's real size to convert the inset.
   */
  function applyCellInset(overlay, spriteInfo, spriteDimensions) {
    if (!spriteInfo.cellInset || !spriteDimensions) {
      overlay.style.clipPath = '';
      overlay.style.transform = '';
      return;
    }

    const insetX = spriteInfo.cellInset / (spriteDimensions.width / spriteInfo.cols);
    const insetY = spriteInfo.cellInset / (spriteDimensions.height / spriteInfo.rows);
    overlay.style.clipPath = `inset(${insetY * 100}% ${insetX * 100}%)`;
    overlay.style.transform = `scale(${1 / (1 - 2 * insetX)}, ${1 / (1 - 2 * insetY)})`;
  }

  /**
   * Create overlay element
   */
  function createOverlay(spriteInfo, containerRect, totalDuration, spriteDimensions) {
    // Create container that matches thumbnail size
    const container = document.createElement('div');
    container.className = 'lp-trickplay-container';
    container.style.width = `${containerRect.width}px`;
    container.style.height = `${containerRect.height}px`;

    // Calculate overlay dimensions respecting aspect ratio
    const dims = spriteDimensions
      ? calculateOverlayDimensions(spriteInfo, spriteDimensions, containerRect.width, containerRect.height)
      : { overlayWidth: containerRect.width, overlayHeight: containerRect.height, offsetX: 0, offsetY: 0 };

    const overlay = document.createElement('div');
    overlay.className = 'lp-trickplay-overlay';

    overlay.style.width = `${dims.overlayWidth}px`;
    overlay.style.height = `${dims.overlayHeight}px`;
    overlay.style.left = `${dims.offsetX}px`;
    overlay.style.top = `${dims.offsetY}px`;
    overlay.style.backgroundImage = `url(${spriteInfo.spriteUrl})`;
    overlay.style.backgroundSize = `${spriteInfo.cols * 100}% ${spriteInfo.rows * 100}%`;
    overlay.style.backgroundPosition = '0% 0%';
    overlay.style.backgroundRepeat = 'no-repeat';
    applyCellInset(overlay, spriteInfo, spriteDimensions);

    container.appendChild(overlay);

    // Add time indicator
    const timeIndicator = document.createElement('div');
    timeIndicator.className = 'lp-trickplay-time';
    timeIndicator.textContent = `0:00 / ${formatTime(totalDuration)}`;
    container.appendChild(timeIndicator);

    return container;
  }

  /**
   * Build the overlay shown when no provider could supply a single frame
   */
  function createUnavailableOverlay(containerRect, unreadCount) {
    const container = document.createElement('div');
    container.className = 'lp-trickplay-container lp-trickplay-container--message';
    container.style.width = `${containerRect.width}px`;
    container.style.height = `${containerRect.height}px`;

    const message = document.createElement('div');
    message.className = 'lp-trickplay-message';
    message.textContent = 'No preview available';

    const detail = document.createElement('span');
    detail.className = 'lp-trickplay-message-detail';
    // Sources we cannot read may well be alive: only blame the video without them
    detail.textContent = unreadCount
      ? 'its other players are not supported'
      : 'this video has probably been removed';
    message.appendChild(detail);

    container.appendChild(message);
    return container;
  }

  /**
   * Update overlay frame based on mouse X position
   */
  function updateFrame(container, spriteInfo, progress, totalDuration) {
    const overlay = container.querySelector('.lp-trickplay-overlay');
    if (!overlay) return;

    // Limit frames based on user setting
    const effectiveFrames = Math.min(spriteInfo.frames, maxFrames);

    // Calculate which frame to show (evenly distributed across sprite)
    const targetFrame = Math.floor(progress * (effectiveFrames - 1));

    // Map to actual frame index in the sprite (for cases where effectiveFrames < sprite.frames)
    const frameIndex = Math.round(targetFrame * (spriteInfo.frames - 1) / (effectiveFrames - 1));

    const col = frameIndex % spriteInfo.cols;
    const row = Math.floor(frameIndex / spriteInfo.cols);

    const xPercent = spriteInfo.cols > 1 ? (col / (spriteInfo.cols - 1)) * 100 : 0;
    const yPercent = spriteInfo.rows > 1 ? (row / (spriteInfo.rows - 1)) * 100 : 0;

    overlay.style.backgroundPosition = `${xPercent}% ${yPercent}%`;

    // Update time indicator
    const timeIndicator = container.querySelector('.lp-trickplay-time');
    if (timeIndicator && totalDuration > 0) {
      const currentTime = Math.floor(progress * totalDuration);
      timeIndicator.textContent = `${formatTime(currentTime)} / ${formatTime(totalDuration)}`;
    }
  }

  /**
   * Reject sheets that are not usable sprites (missing, or placeholder images)
   */
  function isUsableSprite(spriteInfo, dimensions) {
    if (!dimensions.width || !dimensions.height) return false;
    return dimensions.width / spriteInfo.cols >= MIN_FRAME_WIDTH &&
           dimensions.height / spriteInfo.rows >= MIN_FRAME_HEIGHT;
  }

  /**
   * Load a sheet unless its host is paused. Resolves with an outcome: 'found'
   * (with its dimensions), 'missing', or 'later' when nothing can be concluded.
   */
  async function loadSheet(spriteInfo) {
    const host = new URL(spriteInfo.spriteUrl).hostname;
    try {
      const { paused } = await askBackground({ type: 'isPaused', host });
      if (paused) return { outcome: 'later' };
    } catch {
      return { outcome: 'later' };
    }

    const image = await loadSpriteImage(spriteInfo.spriteUrl, SHEET_TIMEOUT_MS);
    // The status of a failed image is not readable, so the service worker pauses
    // a host on a run of failures instead.
    askBackground({ type: 'imageResult', host, status: image.status }).catch(() => {});

    if (image.status === 'timeout') return { outcome: 'later' };
    if (image.status === 'error' || !isUsableSprite(spriteInfo, image)) return { outcome: 'missing' };
    return { outcome: 'found', dimensions: { width: image.width, height: image.height } };
  }

  /**
   * Try to get a displayable sheet out of a candidate. Same outcomes as loadSheet,
   * with the ratio reference of the sheet when it is found.
   */
  async function tryCandidate(candidate) {
    let { outcome, dimensions } = candidate.spriteUrl
      ? await loadSheet(candidate)
      : { outcome: 'missing' };
    if (outcome !== 'found' && candidate.spritePageUrl) {
      try {
        const { html } = await askBackground({ type: 'fetch', url: candidate.spritePageUrl });
        // The page can name several sheets, best first
        for (const sheet of PROVIDERS[candidate.provider].findSheets(html)) {
          Object.assign(candidate, sheet);
          ({ outcome, dimensions } = await loadSheet(candidate));
          if (outcome !== 'missing') break;
        }
      } catch (error) {
        if (error.status !== 404 && error.status !== 410) outcome = 'later';
      }
    }
    if (outcome !== 'found') return { outcome };
    if (!candidate.previewUrl) return { outcome, ratioInfo: dimensions };

    // Deformed sheet: the undistorted preview image gives the real aspect ratio
    const preview = await loadSpriteImage(candidate.previewUrl, PREVIEW_TIMEOUT_MS);
    if (preview.status !== 'ok') return { outcome, ratioInfo: null };
    return {
      outcome,
      ratioInfo: {
        width: (preview.width / candidate.previewCols) * candidate.cols,
        height: (preview.height / candidate.previewRows) * candidate.rows
      }
    };
  }

  /**
   * Expand the "p,a,c,k,e,d" packed scripts of an embed page back to plain text.
   * The payload is only ever read as text, never executed.
   */
  function unpackScripts(html) {
    const packed = /\}\('(.*?)',(\d+),\d+,'([^']*)'\.split\('\|'\)/gs;
    let text = '';
    for (const [, payload, radix, dictionary] of html.matchAll(packed)) {
      const base = Number(radix);
      const words = dictionary.split('|');
      text += payload.replace(/\b\w+\b/g, (token) => {
        const index = parseInt(token, base);
        // Same rule as the packer: only exact encodings of an index are replaced
        return index.toString(base) === token && words[index] ? words[index] : token;
      }) + '\n';
    }
    return text;
  }

  /**
   * Find the sprite URL in a lulu embed page. The player poster names it when it
   * points at the storage host. Otherwise it names the image host that has just
   * failed, so the URL is derived from the video source: the video sits at
   * <host>/<kind>/<dir>/<dir>/<code>_<quality>/... and its sheet at
   * <host>/i/<dir>/<dir>/<code>_xt.jpg. <code> is the storage file code, which
   * is not always the id used in the embed URL. Storage host names are mixed case.
   */
  function extractStorageSpriteUrl(html) {
    const text = unpackScripts(html) + html;
    const location = '(https:\\/\\/[a-zA-Z0-9.-]+)\\/[a-z0-9]+\\/(\\d+)\\/(\\d+)\\/([a-zA-Z0-9]+)_';
    const match = text.match(new RegExp(`image:\\s*["']${location}xt\\.jpg["']`)) ||
                  text.match(new RegExp(`file:\\s*["']${location}`));
    if (!match) return null;
    const [, host, dirA, dirB, code] = match;
    return `${host}/i/${dirA}/${dirB}/${code}_xt.jpg`;
  }

  /**
   * Results outlive the page, except in incognito where nothing may reach the disk
   */
  const canPersist = !chrome.extension?.inIncognitoContext;

  async function readStoredResult(detailUrl) {
    if (!canPersist) return null;
    try {
      const key = STORAGE_PREFIX + detailUrl;
      const result = (await chrome.storage.local.get(key))[key];
      return result && result.expires > Date.now() ? result : null;
    } catch {
      return null;
    }
  }

  function storeResult(detailUrl, result) {
    if (!canPersist) return;
    chrome.storage.local.set({ [STORAGE_PREFIX + detailUrl]: result }).catch(() => {});
  }

  function resetSearch(search) {
    Object.assign(search, {
      result: null,
      // Whether the sheet of a 'found' result was loaded since this page opened
      loaded: false,
      page: null,
      // Candidates waiting for every source to be known
      held: [],
      // Sources and candidates that could not be checked, for the next attempt
      laterSources: [],
      laterHeld: [],
      seen: new Set(),
      embedCount: 0,
      // Sources from providers we cannot read
      unreadCount: 0
    });
  }

  /**
   * Conclude a search. Kinds of result:
   * - found: a sheet to display
   * - gone: the sources we can read have no sheet, or the page lists none
   * - none: nothing we can read, which says nothing about the video
   * - unknown: something could not be checked; kept in memory only, briefly
   */
  function settle(search, kind, ttl, details = {}) {
    search.result = { kind, expires: Date.now() + ttl, ...details };
    search.loaded = kind === 'found';
    if (kind !== 'unknown') storeResult(search.detailUrl, search.result);
    return search.result;
  }

  /**
   * Result that can be displayed without any request, if there is one
   */
  function getReadyResult(detailUrl) {
    const search = searches.get(detailUrl);
    if (!search?.result || search.result.expires <= Date.now()) return null;
    return search.result.kind !== 'found' || search.loaded ? search.result : null;
  }

  /**
   * Find the preview of a detail page. Runs on the same page never overlap: a new
   * one waits for the request the previous one left in flight, and reuses it.
   */
  function findPreview(detailUrl, isCurrent, onProgress) {
    let search = searches.get(detailUrl);
    if (!search) {
      search = { detailUrl, lastRun: Promise.resolve() };
      resetSearch(search);
      searches.set(detailUrl, search);
    }
    search.lastRun = search.lastRun
      .then(() => (isCurrent() ? runSearch(search, isCurrent, onProgress) : null))
      .catch(() => null);
    return search.lastRun;
  }

  /**
   * Look for a sheet one request at a time, and stop at the first rich one.
   * Returns null when interrupted: whatever was learned stays in `search`.
   */
  async function runSearch(search, isCurrent, onProgress) {
    const ready = getReadyResult(search.detailUrl);
    if (ready) return ready;

    if (search.result && search.result.expires <= Date.now()) {
      // An unknown result resumes with what is left to check; others start over
      if (search.result.kind === 'unknown') search.result = null;
      else resetSearch(search);
    }

    // A known sheet only has to be loaded again
    if (!search.result && !search.page) {
      search.result = await readStoredResult(search.detailUrl);
      if (!isCurrent()) return null;
    }
    if (search.result) {
      if (search.result.kind !== 'found') return search.result;
      onProgress(0.5);
      const { outcome } = await loadSheet(search.result.sprite);
      if (outcome === 'found') {
        search.loaded = true;
        return search.result;
      }
      if (outcome === 'later') return null;
      // The sheet has moved or is gone: search again
      resetSearch(search);
      if (!isCurrent()) return null;
    }

    if (search.page && search.page.sources.length + search.laterSources.length &&
        Date.now() - search.page.readAt > PAGE_TTL_MS) {
      resetSearch(search);
    }

    if (!search.page) {
      onProgress(0.05);
      try {
        search.page = await readDetailPage(search.detailUrl);
      } catch {
        return settle(search, 'unknown', UNKNOWN_TTL_MS);
      }
    }

    const { page } = search;
    page.sources.push(...search.laterSources.splice(0));
    search.held.push(...search.laterHeld.splice(0));

    const succeed = (sprite, ratioInfo) => {
      const unchecked = search.laterSources.length + search.laterHeld.length;
      let ttl = sprite.provisional ? PROVISIONAL_TTL_MS : FOUND_TTL_MS;
      if (sprite.frames < BEST_FRAMES && unchecked) ttl = FALLBACK_TTL_MS;
      return settle(search, 'found', ttl, { sprite, ratioInfo });
    };

    // Ask for the sources one by one. A rich candidate is tried on the spot, so
    // the remaining tabs are usually never requested.
    const sourceCount = page.sources.length;
    while (page.sources.length) {
      onProgress(0.15 + 0.6 * (1 - page.sources.length / sourceCount));
      if (!isCurrent()) return null;

      const source = page.sources[0];
      let { embedUrl } = source;
      if (embedUrl === undefined) {
        try {
          const { api, nonce, postId } = page;
          embedUrl = (await askBackground({ type: 'stream', api, nonce, postId, player: source.player })).url;
        } catch {
          // A tab whose request failed is unknown, not empty
          search.laterSources.push(page.sources.shift());
          continue;
        }
      }
      page.sources.shift();

      // The site keeps the player tabs but leaves them without a source once a
      // video loses all of them, which is the clearest signal that it is gone.
      if (!embedUrl) continue;
      search.embedCount++;

      const candidate = parseEmbedUrl(embedUrl);
      if (!candidate) {
        search.unreadCount++;
        continue;
      }

      // Mirrors share their sheets: never ask for the same one twice
      const address = candidate.spriteUrl || candidate.spritePageUrl;
      if (search.seen.has(address)) continue;
      search.seen.add(address);

      if (candidate.frames < BEST_FRAMES || !isCurrent()) {
        search.held.push(candidate);
        continue;
      }
      const { outcome, ratioInfo } = await tryCandidate(candidate);
      if (outcome === 'found') return succeed(candidate, ratioInfo);
      if (outcome === 'later') search.laterHeld.push(candidate);
    }

    // No rich sheet: fall back on the others, richest first. Last-resort providers
    // rarely have a sheet at all, so they come after everything else.
    // Between equals, one whose sheet needs no embed page costs a request less.
    shuffle(search.held).sort((a, b) =>
      (a.lastResort ? 1 : 0) - (b.lastResort ? 1 : 0) || b.frames - a.frames ||
      (a.spriteUrl ? 0 : 1) - (b.spriteUrl ? 0 : 1));
    const heldCount = search.held.length;
    while (search.held.length) {
      onProgress(0.75 + 0.2 * (1 - search.held.length / heldCount));
      if (!isCurrent()) return null;

      const candidate = search.held[0];
      const { outcome, ratioInfo } = await tryCandidate(candidate);
      search.held.shift();
      if (outcome === 'found') return succeed(candidate, ratioInfo);
      if (outcome === 'later') search.laterHeld.push(candidate);
    }

    if (search.laterSources.length || search.laterHeld.length) {
      return settle(search, 'unknown', UNKNOWN_TTL_MS);
    }

    // Nothing anywhere. Call the video gone only when the page itself points that
    // way: either every player slot is empty, or the sources it does list have
    // lost their sprites.
    const gone = (page.hasPlayers && search.embedCount === 0) || search.seen.size > 0;
    return settle(search, gone ? 'gone' : 'none', MISS_TTL_MS, { unreadCount: search.unreadCount });
  }

  /**
   * Place an element exactly over the thumbnail of an article
   */
  function placeOverThumbnail(article, createElement) {
    const thumbnail = findThumbnail(article);

    // Find positioning parent
    let positionParent = thumbnail.parentElement;
    while (positionParent && positionParent !== article) {
      if (getComputedStyle(positionParent).position !== 'static') break;
      positionParent = positionParent.parentElement;
    }
    if (!positionParent) positionParent = article;

    // Ensure parent has relative positioning
    if (getComputedStyle(positionParent).position === 'static') {
      positionParent.style.position = 'relative';
    }

    const thumbnailRect = thumbnail.getBoundingClientRect();
    const parentRect = positionParent.getBoundingClientRect();
    const element = createElement(thumbnailRect);
    element.style.left = `${thumbnailRect.left - parentRect.left}px`;
    element.style.top = `${thumbnailRect.top - parentRect.top}px`;
    positionParent.appendChild(element);
    return element;
  }

  /**
   * Build the loading bar shown at the bottom of the thumbnail during a search
   */
  function createLoader(containerRect) {
    const loader = document.createElement('div');
    loader.className = 'lp-trickplay-loader';
    loader.style.width = `${containerRect.width}px`;
    loader.style.height = `${containerRect.height}px`;

    const track = document.createElement('div');
    track.className = 'lp-trickplay-loader-track';
    const bar = document.createElement('div');
    bar.className = 'lp-trickplay-loader-bar';
    track.appendChild(bar);
    loader.appendChild(track);
    return loader;
  }

  function removeLoader() {
    if (currentLoader) {
      currentLoader.remove();
      currentLoader = null;
    }
  }

  /**
   * Display what a search concluded, if it is worth displaying
   */
  function showResult(article, result) {
    if (result.kind === 'gone') {
      currentOverlay = placeOverThumbnail(
        article, (rect) => createUnavailableOverlay(rect, result.unreadCount));
    } else if (result.kind === 'found') {
      const { sprite, ratioInfo } = result;
      const totalDuration = getDuration(article);
      currentOverlay = placeOverThumbnail(
        article, (rect) => createOverlay(sprite, rect, totalDuration, ratioInfo));

      // Store sprite info and duration on container for mousemove handler
      currentOverlay._spriteInfo = sprite;
      currentOverlay._articleRect = article.getBoundingClientRect();
      currentOverlay._totalDuration = totalDuration;
    }
  }

  /**
   * Handle mouse enter on article
   */
  async function handleMouseEnter(article) {
    // Clean up previous overlay
    cleanupOverlay();

    const token = ++hoverToken;
    const isCurrent = () => token === hoverToken;
    currentArticle = article;

    const detailUrl = getDetailUrl(article);
    if (!detailUrl) return;

    let result = getReadyResult(detailUrl);
    if (!result) {
      await new Promise((resolve) => setTimeout(resolve, HOVER_DELAY_MS));
      if (!isCurrent()) return;

      const loader = placeOverThumbnail(article, createLoader);
      currentLoader = loader;
      const bar = loader.querySelector('.lp-trickplay-loader-bar');
      result = await findPreview(detailUrl, isCurrent, (progress) => {
        bar.style.width = `${progress * 100}%`;
      });

      // Check if we're still hovering the same article
      if (!isCurrent()) return;
      removeLoader();
    }

    if (result) showResult(article, result);
  }

  /**
   * Handle mouse move on article
   */
  function handleMouseMove(e, article) {
    if (!currentOverlay || currentArticle !== article) return;

    if (rafId) {
      cancelAnimationFrame(rafId);
    }

    rafId = requestAnimationFrame(() => {
      if (!currentOverlay) return;

      const rect = currentOverlay._articleRect || article.getBoundingClientRect();
      const spriteInfo = currentOverlay._spriteInfo;
      const totalDuration = currentOverlay._totalDuration || 0;

      if (!spriteInfo) return;

      const progress = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      updateFrame(currentOverlay, spriteInfo, progress, totalDuration);
    });
  }

  /**
   * Clean up overlay
   */
  function cleanupOverlay() {
    // Interrupt the running search so a late result cannot resurrect the overlay
    hoverToken++;

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    removeLoader();

    if (currentOverlay) {
      currentOverlay.remove();
      currentOverlay = null;
    }

    currentArticle = null;
  }

  /**
   * Handle mouse leave
   */
  function handleMouseLeave() {
    cleanupOverlay();
  }

  /**
   * Find the closest article element
   */
  function findClosestArticle(target) {
    return target.closest('article.loop-video');
  }

  /**
   * Initialize event delegation
   */
  function init() {
    // Use event delegation on document
    let hoveredArticle = null;

    document.addEventListener('mouseover', (e) => {
      const article = findClosestArticle(e.target);

      if (article && article !== hoveredArticle) {
        hoveredArticle = article;
        handleMouseEnter(article);
      } else if (!article && hoveredArticle) {
        hoveredArticle = null;
        handleMouseLeave();
      }
    }, { passive: true });

    document.addEventListener('mousemove', (e) => {
      if (hoveredArticle) {
        handleMouseMove(e, hoveredArticle);
      }
    }, { passive: true });

    document.addEventListener('mouseout', (e) => {
      const article = findClosestArticle(e.target);
      const relatedArticle = e.relatedTarget ? findClosestArticle(e.relatedTarget) : null;

      if (article && article === hoveredArticle && relatedArticle !== article) {
        // Check if we're leaving the article entirely
        if (!article.contains(e.relatedTarget)) {
          hoveredArticle = null;
          handleMouseLeave();
        }
      }
    }, { passive: true });

    // Handle dynamic content with MutationObserver
    const observer = new MutationObserver(() => {
      // Event delegation handles new articles automatically
      // Observer kept for potential cache invalidation if needed
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();