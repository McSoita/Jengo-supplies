(function () {
  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const mediaByKey = {
    cement: {
      src: 'assets/products/cement.jpg',
      alt: 'Stacked cement bags in a warehouse',
      emoji: '\u{1F3D7}\uFE0F'
    },
    roofing: {
      src: 'assets/products/roofing.jpg',
      alt: 'Corrugated roofing sheets catching warm light',
      emoji: '\u{1F3E0}'
    },
    rebar: {
      src: 'assets/products/rebar.jpg',
      alt: 'Building frame with exposed rebar on a construction site',
      emoji: '\u{1F529}'
    },
    tileFloor: {
      src: 'assets/products/tile-floor.jpg',
      alt: 'Decorative ceramic floor tiles',
      emoji: '\u2B1B'
    },
    tileWall: {
      src: 'assets/products/tile-wall.jpg',
      alt: 'Light ceramic wall tiles with a clean geometric pattern',
      emoji: '\u2B1C'
    },
    paint: {
      src: 'assets/products/paint.jpg',
      alt: 'Paint tins arranged on a tiled floor',
      emoji: '\u{1F3A8}'
    },
    timber: {
      src: 'assets/products/timber.jpg',
      alt: 'Stacks of timber planks in a lumber yard',
      emoji: '\u{1FAB5}'
    },
    pipes: {
      src: 'assets/products/pipes.jpg',
      alt: 'Industrial pipes and valves mounted on a wall',
      emoji: '\u{1F527}'
    },
    toilet: {
      src: 'assets/products/toilet.jpg',
      alt: 'Modern bathroom with toilet and wash basin',
      emoji: '\u{1F6BD}'
    },
    cable: {
      src: 'assets/products/cable.jpg',
      alt: 'Loose electrical wires ready for installation',
      emoji: '\u26A1'
    },
    breaker: {
      src: 'assets/products/breaker.jpg',
      alt: 'Electrical panel with circuit breakers',
      emoji: '\u{1F50C}'
    },
    grinder: {
      src: 'assets/products/grinder.jpg',
      alt: 'Angle grinder throwing sparks while cutting metal',
      emoji: '\u2699\uFE0F'
    },
    wheelbarrow: {
      src: 'assets/products/wheelbarrow.jpg',
      alt: 'Wheelbarrow loaded with building blocks',
      emoji: '\u{1F6E0}\uFE0F'
    },
    stones: {
      src: 'assets/products/stones.jpg',
      alt: 'Pile of smooth construction stones',
      emoji: '\u{1FAA8}'
    },
    sand: {
      src: 'assets/products/sand.jpg',
      alt: 'Heap of sand with a shovel',
      emoji: '\u26CF\uFE0F'
    }
  };

  const mediaById = {
    1: 'cement',
    2: 'cement',
    3: 'cement',
    4: 'cement',
    5: 'roofing',
    6: 'roofing',
    7: 'roofing',
    8: 'roofing',
    9: 'rebar',
    10: 'rebar',
    11: 'rebar',
    12: 'rebar',
    13: 'tileFloor',
    14: 'tileWall',
    15: 'tileWall',
    16: 'cement',
    17: 'paint',
    18: 'paint',
    19: 'paint',
    20: 'paint',
    21: 'timber',
    22: 'timber',
    23: 'timber',
    24: 'pipes',
    25: 'pipes',
    26: 'pipes',
    27: 'toilet',
    28: 'cable',
    29: 'breaker',
    30: 'grinder',
    31: 'wheelbarrow',
    32: 'stones',
    33: 'sand'
  };

  const keywordMatchers = [
    ['tile adhesive', 'cement'],
    ['white cement', 'cement'],
    ['powermax', 'cement'],
    ['portland cement', 'cement'],
    ['cement', 'cement'],
    ['roofing nail', 'roofing'],
    ['corrugated', 'roofing'],
    ['versatile profile', 'roofing'],
    ['box profile', 'roofing'],
    ['roofing', 'roofing'],
    ['mabati', 'roofing'],
    ['brc mesh', 'rebar'],
    ['rebar', 'rebar'],
    ['steel rebar', 'rebar'],
    ['devki d', 'rebar'],
    ['steel', 'rebar'],
    ['porcelain', 'tileWall'],
    ['wall tile', 'tileWall'],
    ['ceramic tile', 'tileFloor'],
    ['floor tile', 'tileFloor'],
    ['tile', 'tileFloor'],
    ['weather guard', 'paint'],
    ['weathershield', 'paint'],
    ['undercoat', 'paint'],
    ['paint', 'paint'],
    ['plywood', 'timber'],
    ['timber', 'timber'],
    ['wood', 'timber'],
    ['ppr gate valve', 'pipes'],
    ['waste pipe', 'pipes'],
    ['ppr pipe', 'pipes'],
    ['pressure pipe', 'pipes'],
    ['upvc pipe', 'pipes'],
    ['pipe', 'pipes'],
    ['valve', 'pipes'],
    ['toilet', 'toilet'],
    ['cistern', 'toilet'],
    ['circuit breaker', 'breaker'],
    ['mcb', 'breaker'],
    ['twin & earth', 'cable'],
    ['electrical wire', 'cable'],
    ['electrical cable', 'cable'],
    ['cable', 'cable'],
    ['angle grinder', 'grinder'],
    ['wheelbarrow', 'wheelbarrow'],
    ['machine cut stones', 'stones'],
    ['stones', 'stones'],
    ['river sand', 'sand'],
    ['sand', 'sand']
  ];

  function keyFromText(text) {
    const value = String(text || '').toLowerCase();
    if (!value) {
      return '';
    }

    for (const [needle, key] of keywordMatchers) {
      if (value.includes(needle)) {
        return key;
      }
    }

    return '';
  }

  function resolveMedia(key) {
    if (!key || !mediaByKey[key]) {
      return null;
    }

    return { key, ...mediaByKey[key] };
  }

  function getMedia(input) {
    let id = 0;
    let descriptor = '';

    if (typeof input === 'number') {
      id = input;
    } else if (typeof input === 'string') {
      descriptor = input;
      if (/^\d+$/.test(input.trim())) {
        id = Number(input);
      }
    } else if (input && typeof input === 'object') {
      id = Number(input.id) || 0;
      descriptor = [input.name, input.brand, input.cat, input.label]
        .filter(Boolean)
        .join(' ');
    }

    if (id && mediaById[id]) {
      return resolveMedia(mediaById[id]);
    }

    return resolveMedia(keyFromText(descriptor));
  }

  function renderImage(media, alt, className, eager) {
    if (!media || !media.src) {
      return '';
    }

    return `<img class="${escapeHtml(className || 'product-media-photo')}" src="${escapeHtml(media.src)}" alt="${escapeHtml(alt || media.alt || 'Product image')}" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer">`;
  }

  window.ProductMedia = {
    byId: mediaById,
    byKey: mediaByKey,
    escapeHtml,
    get: getMedia,
    renderImage
  };
})();
