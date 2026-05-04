(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.JengoLegacyCatalog = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const products = [
  {
    "legacyId": 1,
    "id": 1,
    "name": "Bamburi Portland Cement 50kg",
    "brand": "Bamburi",
    "category": "cement",
    "cat": "cement",
    "price": 820,
    "regularPrice": 900,
    "discountPrice": 820,
    "unit": "bag",
    "emoji": "🏗️",
    "badge": "hot",
    "rating": 4.8,
    "reviews": 312,
    "description": "General purpose cement ideal for all standard concrete works, bricklaying, and plastering.",
    "variants": {
      "Quantity": [
        "1 Bag",
        "10 Bags (Bulk)",
        "50 Bags (Pallet)"
      ]
    },
    "specs": {
      "Standard": "KS EAS 148-1",
      "Class": "32.5N",
      "Weight": "50kg"
    },
    "features": [
      "High workability",
      "Excellent finish",
      "Reduced shrinkage"
    ],
    "related": [
      2,
      13,
      32
    ],
    "image": "assets/products/cement.jpg",
    "imageUrls": [
      "assets/products/cement.jpg"
    ],
    "sortIndex": 0
  },
  {
    "legacyId": 2,
    "id": 2,
    "name": "Bamburi Powermax Cement 50kg",
    "brand": "Bamburi",
    "category": "cement",
    "cat": "cement",
    "price": 950,
    "regularPrice": 950,
    "discountPrice": null,
    "unit": "bag",
    "emoji": "🏗️",
    "badge": null,
    "rating": 4.9,
    "reviews": 145,
    "description": "Premium high-strength cement designed for heavy structural applications like suspended slabs and columns.",
    "variants": {
      "Quantity": [
        "1 Bag",
        "10 Bags (Bulk)",
        "50 Bags (Pallet)"
      ]
    },
    "specs": {
      "Standard": "KS EAS 148-1",
      "Class": "42.5N",
      "Weight": "50kg"
    },
    "features": [
      "Fast setting time",
      "High early strength",
      "Ideal for precast"
    ],
    "related": [
      1,
      9,
      32
    ],
    "image": "assets/products/cement.jpg",
    "imageUrls": [
      "assets/products/cement.jpg"
    ],
    "sortIndex": 1
  },
  {
    "legacyId": 3,
    "id": 3,
    "name": "Savanna Cement 50kg",
    "brand": "Savanna",
    "category": "cement",
    "cat": "cement",
    "price": 790,
    "regularPrice": 850,
    "discountPrice": 790,
    "unit": "bag",
    "emoji": "🏗️",
    "badge": "deal",
    "rating": 4.6,
    "reviews": 210,
    "description": "Affordable, reliable cement perfect for masonry, block making, and general repairs.",
    "variants": {
      "Quantity": [
        "1 Bag",
        "10 Bags",
        "40 Bags (Pallet)"
      ]
    },
    "specs": {
      "Standard": "KS EAS 148-1",
      "Class": "32.5N",
      "Weight": "50kg"
    },
    "features": [
      "Smooth plastering",
      "Cost-effective",
      "Consistent quality"
    ],
    "related": [
      1,
      33,
      32
    ],
    "image": "assets/products/cement.jpg",
    "imageUrls": [
      "assets/products/cement.jpg"
    ],
    "sortIndex": 2
  },
  {
    "legacyId": 4,
    "id": 4,
    "name": "Crown White Cement 5kg",
    "brand": "Crown",
    "category": "cement",
    "cat": "cement",
    "price": 1200,
    "regularPrice": 1200,
    "discountPrice": null,
    "unit": "bag",
    "emoji": "🎨",
    "badge": null,
    "rating": 4.5,
    "reviews": 89,
    "description": "Pure white cement for architectural finishes, terrazzo floors, and decorative concrete.",
    "variants": {
      "Quantity": [
        "5kg Bag",
        "25kg Bag"
      ]
    },
    "specs": {
      "Type": "White Portland",
      "Setting Time": "Fast",
      "Color": "Pure White"
    },
    "features": [
      "High whiteness",
      "Excellent for grouting",
      "Smooth finish"
    ],
    "related": [
      13,
      14,
      16
    ],
    "image": "assets/products/cement.jpg",
    "imageUrls": [
      "assets/products/cement.jpg"
    ],
    "sortIndex": 3
  },
  {
    "legacyId": 5,
    "id": 5,
    "name": "MRM Versatile Profile 2M",
    "brand": "MRM",
    "category": "roofing",
    "cat": "roofing",
    "price": 1850,
    "regularPrice": 1850,
    "discountPrice": null,
    "unit": "sheet",
    "emoji": "🏠",
    "badge": "hot",
    "rating": 4.8,
    "reviews": 450,
    "description": "Premium tile-shaped prepainted roofing sheets offering the aesthetic of tiles with the strength of steel.",
    "variants": {
      "Color": [
        "Brick Red",
        "Charcoal Grey",
        "Tile Green"
      ],
      "Length": [
        "2 Metres",
        "2.5 Metres",
        "3 Metres"
      ]
    },
    "specs": {
      "Gauge": "28G",
      "Material": "Alu-Zinc",
      "Effective Width": "1000mm"
    },
    "features": [
      "Fade-resistant paint",
      "Anti-rust coating",
      "Lightweight"
    ],
    "related": [
      6,
      8,
      22
    ],
    "image": "assets/products/roofing.jpg",
    "imageUrls": [
      "assets/products/roofing.jpg"
    ],
    "sortIndex": 4
  },
  {
    "legacyId": 6,
    "id": 6,
    "name": "MRM Dumuzas Corrugated 2.5M",
    "brand": "MRM",
    "category": "roofing",
    "cat": "roofing",
    "price": 1200,
    "regularPrice": 1200,
    "discountPrice": null,
    "unit": "sheet",
    "emoji": "🏠",
    "badge": null,
    "rating": 4.7,
    "reviews": 320,
    "description": "Classic zinc-aluminium corrugated sheets for durable and economical roofing.",
    "variants": {
      "Length": [
        "2 Metres",
        "2.5 Metres",
        "3 Metres"
      ]
    },
    "specs": {
      "Gauge": "30G",
      "Material": "Zinc-Alu Finish",
      "Profile": "Corrugated"
    },
    "features": [
      "Highly reflective",
      "Thermal efficiency",
      "Long lifespan"
    ],
    "related": [
      5,
      8,
      21
    ],
    "image": "assets/products/roofing.jpg",
    "imageUrls": [
      "assets/products/roofing.jpg"
    ],
    "sortIndex": 5
  },
  {
    "legacyId": 7,
    "id": 7,
    "name": "Rambai Box Profile 3M",
    "brand": "Rambai",
    "category": "roofing",
    "cat": "roofing",
    "price": 1500,
    "regularPrice": 1500,
    "discountPrice": null,
    "unit": "sheet",
    "emoji": "🏭",
    "badge": "new",
    "rating": 4.5,
    "reviews": 112,
    "description": "Modern box profile prepainted sheets ideal for commercial and modern residential roofing.",
    "variants": {
      "Color": [
        "Maroon",
        "Ocean Blue",
        "Dark Grey"
      ]
    },
    "specs": {
      "Gauge": "28G",
      "Width": "850mm",
      "Finish": "Matte"
    },
    "features": [
      "Modern look",
      "Excellent water runoff",
      "Durable"
    ],
    "related": [
      5,
      8,
      10
    ],
    "image": "assets/products/roofing.jpg",
    "imageUrls": [
      "assets/products/roofing.jpg"
    ],
    "sortIndex": 6
  },
  {
    "legacyId": 8,
    "id": 8,
    "name": "MRM Roofing Nails 1kg",
    "brand": "MRM",
    "category": "roofing",
    "cat": "roofing",
    "price": 350,
    "regularPrice": 350,
    "discountPrice": null,
    "unit": "pkt",
    "emoji": "🔨",
    "badge": null,
    "rating": 4.9,
    "reviews": 502,
    "description": "Galvanized roofing nails with umbrella heads and rubber washers to prevent leaks.",
    "variants": {
      "Size": [
        "2.5 inch",
        "3 inch"
      ]
    },
    "specs": {
      "Material": "Galvanized Steel",
      "Washer": "Rubber bonded",
      "Weight": "1kg"
    },
    "features": [
      "Rust resistant",
      "Leak-proof seal",
      "Sharp points"
    ],
    "related": [
      5,
      6,
      7,
      30
    ],
    "image": "assets/products/roofing.jpg",
    "imageUrls": [
      "assets/products/roofing.jpg"
    ],
    "sortIndex": 7
  },
  {
    "legacyId": 9,
    "id": 9,
    "name": "Devki D8 Rebar (Y8)",
    "brand": "Devki",
    "category": "steel",
    "cat": "steel",
    "price": 650,
    "regularPrice": 650,
    "discountPrice": null,
    "unit": "length",
    "emoji": "🏗️",
    "badge": null,
    "rating": 4.8,
    "reviews": 289,
    "description": "8mm twisted ribbed bar for concrete reinforcement, specifically links and rings.",
    "variants": {
      "Quantity": [
        "1 Piece (12m)",
        "50 Pieces (Bundle)"
      ]
    },
    "specs": {
      "Diameter": "8mm",
      "Length": "12 Metres",
      "Standard": "KS 573"
    },
    "features": [
      "High yield strength",
      "Excellent bonding",
      "Standard uniform weight"
    ],
    "related": [
      10,
      11,
      1
    ],
    "image": "assets/products/rebar.jpg",
    "imageUrls": [
      "assets/products/rebar.jpg"
    ],
    "sortIndex": 8
  },
  {
    "legacyId": 10,
    "id": 10,
    "name": "Devki D10 Rebar (Y10)",
    "brand": "Devki",
    "category": "steel",
    "cat": "steel",
    "price": 950,
    "regularPrice": 950,
    "discountPrice": null,
    "unit": "length",
    "emoji": "🏗️",
    "badge": "hot",
    "rating": 4.9,
    "reviews": 412,
    "description": "10mm deformed reinforcing steel bar for structural concrete slabs and foundation footings.",
    "variants": {
      "Quantity": [
        "1 Piece (12m)",
        "50 Pieces (Bundle)"
      ]
    },
    "specs": {
      "Diameter": "10mm",
      "Length": "12 Metres",
      "Standard": "KS 573"
    },
    "features": [
      "Ribbed for max grip",
      "High tensile strength",
      "Weldable"
    ],
    "related": [
      9,
      11,
      2
    ],
    "image": "assets/products/rebar.jpg",
    "imageUrls": [
      "assets/products/rebar.jpg"
    ],
    "sortIndex": 9
  },
  {
    "legacyId": 11,
    "id": 11,
    "name": "Devki D12 Rebar (Y12)",
    "brand": "Devki",
    "category": "steel",
    "cat": "steel",
    "price": 1350,
    "regularPrice": 1350,
    "discountPrice": null,
    "unit": "length",
    "emoji": "🏗️",
    "badge": null,
    "rating": 4.8,
    "reviews": 198,
    "description": "12mm heavy-duty twisted rebar for primary structural reinforcement in columns and beams.",
    "variants": {
      "Quantity": [
        "1 Piece (12m)",
        "50 Pieces (Bundle)"
      ]
    },
    "specs": {
      "Diameter": "12mm",
      "Length": "12 Metres",
      "Grade": "500"
    },
    "features": [
      "Earthquake resistant",
      "Heavy load bearing",
      "Anti-corrosion treated"
    ],
    "related": [
      10,
      12,
      2
    ],
    "image": "assets/products/rebar.jpg",
    "imageUrls": [
      "assets/products/rebar.jpg"
    ],
    "sortIndex": 10
  },
  {
    "legacyId": 12,
    "id": 12,
    "name": "Devki BRC Mesh A142",
    "brand": "Devki",
    "category": "steel",
    "cat": "steel",
    "price": 5800,
    "regularPrice": 5800,
    "discountPrice": null,
    "unit": "roll",
    "emoji": "🕸️",
    "badge": null,
    "rating": 4.7,
    "reviews": 87,
    "description": "Welded steel wire mesh for ground slabs, driveways, and suspended floor reinforcement.",
    "variants": {
      "Size": [
        "48m x 2.4m Roll",
        "Custom Cut (per M)"
      ]
    },
    "specs": {
      "Wire Pitch": "200mm x 200mm",
      "Wire Dia": "6mm",
      "Standard": "BS 4483"
    },
    "features": [
      "Prevents slab cracking",
      "Easy to unroll",
      "Heavy duty"
    ],
    "related": [
      9,
      10,
      32
    ],
    "image": "assets/products/rebar.jpg",
    "imageUrls": [
      "assets/products/rebar.jpg"
    ],
    "sortIndex": 11
  },
  {
    "legacyId": 13,
    "id": 13,
    "name": "Savanna Floor Tiles 40x40",
    "brand": "Savanna",
    "category": "tiles",
    "cat": "tiles",
    "price": 1100,
    "regularPrice": 1300,
    "discountPrice": 1100,
    "unit": "sqm",
    "emoji": "⬛",
    "badge": "hot",
    "rating": 4.6,
    "reviews": 340,
    "description": "Matte finish ceramic floor tiles offering excellent slip resistance and durability for high traffic areas.",
    "variants": {
      "Color/Pattern": [
        "Terracotta",
        "Grey Stone",
        "Beige Sand"
      ]
    },
    "specs": {
      "Size": "400x400mm",
      "Finish": "Matte",
      "Box Coverage": "1.44 Sqm"
    },
    "features": [
      "Anti-slip surface",
      "Stain resistant",
      "Easy to clean"
    ],
    "related": [
      14,
      15,
      16
    ],
    "image": "assets/products/tile-floor.jpg",
    "imageUrls": [
      "assets/products/tile-floor.jpg"
    ],
    "sortIndex": 12
  },
  {
    "legacyId": 14,
    "id": 14,
    "name": "Savanna Wall Tiles 20x30",
    "brand": "Savanna",
    "category": "tiles",
    "cat": "tiles",
    "price": 950,
    "regularPrice": 950,
    "discountPrice": null,
    "unit": "sqm",
    "emoji": "⬜",
    "badge": null,
    "rating": 4.5,
    "reviews": 210,
    "description": "Glossy ceramic wall tiles perfect for kitchens, bathrooms, and wet areas.",
    "variants": {
      "Color/Pattern": [
        "Pure White",
        "Ivory Marble",
        "Ocean Blue"
      ]
    },
    "specs": {
      "Size": "200x300mm",
      "Finish": "High Gloss",
      "Box Coverage": "1.5 Sqm"
    },
    "features": [
      "Waterproof glaze",
      "Bright reflective finish",
      "Mould resistant"
    ],
    "related": [
      13,
      16,
      4
    ],
    "image": "assets/products/tile-wall.jpg",
    "imageUrls": [
      "assets/products/tile-wall.jpg"
    ],
    "sortIndex": 13
  },
  {
    "legacyId": 15,
    "id": 15,
    "name": "Savanna Porcelain 60x60",
    "brand": "Savanna",
    "category": "tiles",
    "cat": "tiles",
    "price": 2200,
    "regularPrice": 2200,
    "discountPrice": null,
    "unit": "sqm",
    "emoji": "✨",
    "badge": "new",
    "rating": 4.9,
    "reviews": 156,
    "description": "Luxury large-format porcelain tiles. Highly durable with a premium polished finish for living rooms and lobbies.",
    "variants": {
      "Color/Pattern": [
        "Carrara White",
        "Onyx Black",
        "Cream Marble"
      ]
    },
    "specs": {
      "Size": "600x600mm",
      "Material": "Porcelain",
      "Finish": "Polished"
    },
    "features": [
      "Scratch resistant",
      "Rectified edges for thin grout",
      "High load capacity"
    ],
    "related": [
      13,
      16,
      4
    ],
    "image": "assets/products/tile-wall.jpg",
    "imageUrls": [
      "assets/products/tile-wall.jpg"
    ],
    "sortIndex": 14
  },
  {
    "legacyId": 16,
    "id": 16,
    "name": "Crown Tile Adhesive 25kg",
    "brand": "Crown",
    "category": "tiles",
    "cat": "tiles",
    "price": 750,
    "regularPrice": 850,
    "discountPrice": 750,
    "unit": "bag",
    "emoji": "🪣",
    "badge": "deal",
    "rating": 4.7,
    "reviews": 480,
    "description": "High bond strength cementitious tile adhesive for fixing ceramic and porcelain tiles.",
    "variants": {
      "Type": [
        "Standard (Internal)",
        "Waterproof (External)"
      ]
    },
    "specs": {
      "Weight": "25kg",
      "Coverage": "4-5 Sqm per bag",
      "Setting Time": "24 Hours"
    },
    "features": [
      "Excellent grab",
      "No vertical slip",
      "Long open time"
    ],
    "related": [
      13,
      14,
      15
    ],
    "image": "assets/products/cement.jpg",
    "imageUrls": [
      "assets/products/cement.jpg"
    ],
    "sortIndex": 15
  },
  {
    "legacyId": 17,
    "id": 17,
    "name": "Crown Silk Vinyl Paint 20L",
    "brand": "Crown",
    "category": "paint",
    "cat": "paint",
    "price": 8500,
    "regularPrice": 8500,
    "discountPrice": null,
    "unit": "tin",
    "emoji": "🎨",
    "badge": "hot",
    "rating": 4.8,
    "reviews": 620,
    "description": "Premium interior emulsion with a mid-sheen finish. Fully washable and highly durable.",
    "variants": {
      "Color": [
        "Brilliant White",
        "Soft Magnolia",
        "Barley White"
      ]
    },
    "specs": {
      "Finish": "Silk/Satin",
      "Coverage": "13-15 Sqm/L",
      "Drying Time": "2-4 Hours"
    },
    "features": [
      "100% Washable",
      "Resists fading",
      "Low VOC / Low Odour"
    ],
    "related": [
      18,
      20,
      31
    ],
    "image": "assets/products/paint.jpg",
    "imageUrls": [
      "assets/products/paint.jpg"
    ],
    "sortIndex": 16
  },
  {
    "legacyId": 18,
    "id": 18,
    "name": "Crown Weather Guard 20L",
    "brand": "Crown",
    "category": "paint",
    "cat": "paint",
    "price": 9200,
    "regularPrice": 9200,
    "discountPrice": null,
    "unit": "tin",
    "emoji": "🏠",
    "badge": null,
    "rating": 4.9,
    "reviews": 315,
    "description": "Tough exterior paint formulated with anti-fungal properties to withstand harsh Kenyan weather.",
    "variants": {
      "Color": [
        "Brilliant White",
        "Cream",
        "Terracotta"
      ]
    },
    "specs": {
      "Finish": "Smooth Matte",
      "Coverage": "12-14 Sqm/L",
      "Use": "Exterior Walls"
    },
    "features": [
      "UV Resistant",
      "Anti-algae/fungus",
      "Bridges hairline cracks"
    ],
    "related": [
      17,
      20,
      30
    ],
    "image": "assets/products/paint.jpg",
    "imageUrls": [
      "assets/products/paint.jpg"
    ],
    "sortIndex": 17
  },
  {
    "legacyId": 19,
    "id": 19,
    "name": "Dulux WeatherShield 20L",
    "brand": "Dulux",
    "category": "paint",
    "cat": "paint",
    "price": 9800,
    "regularPrice": 9800,
    "discountPrice": null,
    "unit": "tin",
    "emoji": "🌦️",
    "badge": null,
    "rating": 4.8,
    "reviews": 190,
    "description": "High-performance exterior wall paint with ultimate protection against rain and sun.",
    "variants": {
      "Color": [
        "Pure White",
        "Magnolia",
        "Stone Grey"
      ]
    },
    "specs": {
      "Finish": "Matte",
      "Technology": "Keep Cool™",
      "Guarantee": "10 Years"
    },
    "features": [
      "Reflects heat",
      "Extreme dirt resistance",
      "Waterproof"
    ],
    "related": [
      17,
      18,
      20
    ],
    "image": "assets/products/paint.jpg",
    "imageUrls": [
      "assets/products/paint.jpg"
    ],
    "sortIndex": 18
  },
  {
    "legacyId": 20,
    "id": 20,
    "name": "Crown Covermatt Undercoat 4L",
    "brand": "Crown",
    "category": "paint",
    "cat": "paint",
    "price": 1800,
    "regularPrice": 1800,
    "discountPrice": null,
    "unit": "tin",
    "emoji": "🖌️",
    "badge": null,
    "rating": 4.6,
    "reviews": 145,
    "description": "High-opacity primer and undercoat to prepare interior and exterior surfaces for topcoats.",
    "variants": {
      "Size": [
        "4 Litres",
        "20 Litres"
      ]
    },
    "specs": {
      "Base": "Water-based",
      "Coverage": "10-12 Sqm/L",
      "Drying Time": "2 Hours"
    },
    "features": [
      "Hides imperfections",
      "Improves topcoat adhesion",
      "Economical"
    ],
    "related": [
      17,
      18,
      19
    ],
    "image": "assets/products/paint.jpg",
    "imageUrls": [
      "assets/products/paint.jpg"
    ],
    "sortIndex": 19
  },
  {
    "legacyId": 21,
    "id": 21,
    "name": "Cypress Timber 2x2",
    "brand": "Kenya Timber",
    "category": "timber",
    "cat": "timber",
    "price": 65,
    "regularPrice": 65,
    "discountPrice": null,
    "unit": "ft",
    "emoji": "🪵",
    "badge": null,
    "rating": 4.5,
    "reviews": 305,
    "description": "Treated structural cypress timber, perfect for roofing brandering, framing, and general carpentry.",
    "variants": {
      "Length": [
        "10 Feet",
        "12 Feet",
        "18 Feet"
      ]
    },
    "specs": {
      "Dimensions": "2\" x 2\" (50x50mm)",
      "Treatment": "CCA Treated",
      "Wood Type": "Softwood"
    },
    "features": [
      "Termite resistant",
      "Kiln dried options",
      "Straight grain"
    ],
    "related": [
      22,
      23,
      8
    ],
    "image": "assets/products/timber.jpg",
    "imageUrls": [
      "assets/products/timber.jpg"
    ],
    "sortIndex": 20
  },
  {
    "legacyId": 22,
    "id": 22,
    "name": "Cypress Timber 6x1",
    "brand": "Kenya Timber",
    "category": "timber",
    "cat": "timber",
    "price": 110,
    "regularPrice": 110,
    "discountPrice": null,
    "unit": "ft",
    "emoji": "🪵",
    "badge": null,
    "rating": 4.7,
    "reviews": 180,
    "description": "Wide treated cypress boards commonly used for fascia boards, shelving, and formwork.",
    "variants": {
      "Length": [
        "10 Feet",
        "12 Feet",
        "18 Feet"
      ]
    },
    "specs": {
      "Dimensions": "6\" x 1\" (150x25mm)",
      "Treatment": "CCA Treated",
      "Wood Type": "Softwood"
    },
    "features": [
      "Smooth planed finish available",
      "Durable",
      "Termite treated"
    ],
    "related": [
      21,
      23,
      5
    ],
    "image": "assets/products/timber.jpg",
    "imageUrls": [
      "assets/products/timber.jpg"
    ],
    "sortIndex": 21
  },
  {
    "legacyId": 23,
    "id": 23,
    "name": "Marine Plywood 8x4",
    "brand": "Kenya Timber",
    "category": "timber",
    "cat": "timber",
    "price": 3500,
    "regularPrice": 3500,
    "discountPrice": null,
    "unit": "sheet",
    "emoji": "🛹",
    "badge": "hot",
    "rating": 4.8,
    "reviews": 250,
    "description": "High-grade water-resistant plywood ideal for exterior use, formwork, and wet areas like bathrooms.",
    "variants": {
      "Thickness": [
        "9mm",
        "18mm (Heavy Duty)"
      ]
    },
    "specs": {
      "Dimensions": "8ft x 4ft",
      "Glue": "WBP (Weather/Boil Proof)",
      "Layers": "9-13 plies"
    },
    "features": [
      "Waterproof glue",
      "No core voids",
      "High structural strength"
    ],
    "related": [
      21,
      22,
      30
    ],
    "image": "assets/products/timber.jpg",
    "imageUrls": [
      "assets/products/timber.jpg"
    ],
    "sortIndex": 22
  },
  {
    "legacyId": 24,
    "id": 24,
    "name": "Elson PPR Pipe 20mm",
    "brand": "Elson",
    "category": "plumbing",
    "cat": "plumbing",
    "price": 450,
    "regularPrice": 450,
    "discountPrice": null,
    "unit": "length",
    "emoji": "🚰",
    "badge": null,
    "rating": 4.8,
    "reviews": 390,
    "description": "PN20 hot and cold water PPR pipe. 4-metre length. Safe for drinking water installations.",
    "variants": {
      "Size": [
        "20mm",
        "25mm",
        "32mm"
      ]
    },
    "specs": {
      "Pressure Rating": "PN20",
      "Length": "4 Metres",
      "Material": "Polypropylene"
    },
    "features": [
      "Heat fusion jointing",
      "No scaling/rust",
      "Suitable for hot water"
    ],
    "related": [
      26,
      25,
      27
    ],
    "image": "assets/products/pipes.jpg",
    "imageUrls": [
      "assets/products/pipes.jpg"
    ],
    "sortIndex": 23
  },
  {
    "legacyId": 25,
    "id": 25,
    "name": "Elson PVC Waste Pipe 40mm",
    "brand": "Elson",
    "category": "plumbing",
    "cat": "plumbing",
    "price": 550,
    "regularPrice": 550,
    "discountPrice": null,
    "unit": "length",
    "emoji": "🚽",
    "badge": null,
    "rating": 4.6,
    "reviews": 180,
    "description": "Standard grey PVC pipe for interior domestic waste drainage (sinks, showers).",
    "variants": {
      "Size": [
        "40mm (1.5\")",
        "50mm (2\")"
      ]
    },
    "specs": {
      "Class": "Class D",
      "Length": "6 Metres",
      "Color": "Grey"
    },
    "features": [
      "Chemical resistant",
      "Smooth bore for high flow",
      "Solvent weld"
    ],
    "related": [
      24,
      27,
      26
    ],
    "image": "assets/products/pipes.jpg",
    "imageUrls": [
      "assets/products/pipes.jpg"
    ],
    "sortIndex": 24
  },
  {
    "legacyId": 26,
    "id": 26,
    "name": "PPR Gate Valve 20mm",
    "brand": "Elson",
    "category": "plumbing",
    "cat": "plumbing",
    "price": 850,
    "regularPrice": 850,
    "discountPrice": null,
    "unit": "pc",
    "emoji": "🔧",
    "badge": null,
    "rating": 4.7,
    "reviews": 112,
    "description": "Heavy-duty brass-core gate valve encased in PPR for direct fusion welding into pipelines.",
    "variants": {
      "Size": [
        "20mm",
        "25mm",
        "32mm"
      ]
    },
    "specs": {
      "Material": "PPR + Brass",
      "Pressure Rating": "PN20",
      "Handle": "Wheel handle"
    },
    "features": [
      "Leak-proof seal",
      "Easy to turn",
      "Corrosion free"
    ],
    "related": [
      24,
      25
    ],
    "image": "assets/products/pipes.jpg",
    "imageUrls": [
      "assets/products/pipes.jpg"
    ],
    "sortIndex": 25
  },
  {
    "legacyId": 27,
    "id": 27,
    "name": "Complete Toilet Cistern Kit",
    "brand": "Savanna",
    "category": "plumbing",
    "cat": "plumbing",
    "price": 8500,
    "regularPrice": 10000,
    "discountPrice": 8500,
    "unit": "set",
    "emoji": "🚽",
    "badge": "deal",
    "rating": 4.5,
    "reviews": 85,
    "description": "Close-coupled ceramic toilet suite including pan, dual-flush cistern, and soft-close seat.",
    "variants": {
      "Trap Type": [
        "P-Trap (Wall)",
        "S-Trap (Floor)"
      ]
    },
    "specs": {
      "Material": "Vitreous China",
      "Flush": "3L / 6L Dual",
      "Color": "White"
    },
    "features": [
      "Water-saving flush",
      "Hygienic glaze",
      "Quiet fill valve"
    ],
    "related": [
      24,
      25,
      14
    ],
    "image": "assets/products/toilet.jpg",
    "imageUrls": [
      "assets/products/toilet.jpg"
    ],
    "sortIndex": 26
  },
  {
    "legacyId": 28,
    "id": 28,
    "name": "Prysmian 1.5mm Twin & Earth",
    "brand": "Prysmian",
    "category": "electrical",
    "cat": "electrical",
    "price": 4200,
    "regularPrice": 4200,
    "discountPrice": null,
    "unit": "roll",
    "emoji": "⚡",
    "badge": "hot",
    "rating": 4.9,
    "reviews": 520,
    "description": "1.5mm² flat wiring cable used primarily for domestic lighting circuits. 100m roll.",
    "variants": {
      "Size": [
        "1.5mm (Lighting)",
        "2.5mm (Sockets)"
      ]
    },
    "specs": {
      "Length": "100 Metres",
      "Conductors": "Solid Copper",
      "Sheath": "PVC"
    },
    "features": [
      "KS certified",
      "Easy to strip",
      "High conductivity"
    ],
    "related": [
      29,
      30
    ],
    "image": "assets/products/cable.jpg",
    "imageUrls": [
      "assets/products/cable.jpg"
    ],
    "sortIndex": 27
  },
  {
    "legacyId": 29,
    "id": 29,
    "name": "Schneider 32A MCB",
    "brand": "Schneider",
    "category": "electrical",
    "cat": "electrical",
    "price": 650,
    "regularPrice": 650,
    "discountPrice": null,
    "unit": "pc",
    "emoji": "🔌",
    "badge": null,
    "rating": 4.8,
    "reviews": 215,
    "description": "Single-pole miniature circuit breaker (MCB) for protecting ring mains and socket circuits.",
    "variants": {
      "Rating": [
        "10A (Lights)",
        "20A (Water Heater)",
        "32A (Sockets)"
      ]
    },
    "specs": {
      "Poles": "1P",
      "Curve": "C-Curve",
      "Breaking Capacity": "6kA"
    },
    "features": [
      "Fast tripping mechanism",
      "DIN rail mount",
      "Reliable protection"
    ],
    "related": [
      28,
      30
    ],
    "image": "assets/products/breaker.jpg",
    "imageUrls": [
      "assets/products/breaker.jpg"
    ],
    "sortIndex": 28
  },
  {
    "legacyId": 30,
    "id": 30,
    "name": "Bosch Angle Grinder 115mm",
    "brand": "Bosch",
    "category": "tools",
    "cat": "tools",
    "price": 6500,
    "regularPrice": 6500,
    "discountPrice": null,
    "unit": "pc",
    "emoji": "⚙️",
    "badge": null,
    "rating": 4.9,
    "reviews": 310,
    "description": "Professional 750W angle grinder for cutting and grinding metal, masonry, and tiles.",
    "variants": {
      "Model": [
        "GWS 750 (Standard)",
        "GWS 900 (Heavy Duty)"
      ]
    },
    "specs": {
      "Power": "750W",
      "Disc Size": "115mm",
      "No-load speed": "11,000 rpm"
    },
    "features": [
      "Ergonomic grip",
      "Restart protection",
      "Burst-proof guard"
    ],
    "related": [
      8,
      9,
      13
    ],
    "image": "assets/products/grinder.jpg",
    "imageUrls": [
      "assets/products/grinder.jpg"
    ],
    "sortIndex": 29
  },
  {
    "legacyId": 31,
    "id": 31,
    "name": "Truper Wheelbarrow",
    "brand": "Truper",
    "category": "tools",
    "cat": "tools",
    "price": 5500,
    "regularPrice": 6200,
    "discountPrice": 5500,
    "unit": "pc",
    "emoji": "🛒",
    "badge": "deal",
    "rating": 4.6,
    "reviews": 480,
    "description": "Heavy-duty steel tray wheelbarrow with a pneumatic tyre, designed for rough construction sites.",
    "variants": {
      "Tyre": [
        "Pneumatic (Air)",
        "Solid Rubber (Puncture proof)"
      ]
    },
    "specs": {
      "Capacity": "6 Cubic Feet",
      "Tray Material": "Steel",
      "Handles": "Hardwood"
    },
    "features": [
      "Deep tray",
      "Reinforced frame",
      "Easy to maneuver"
    ],
    "related": [
      1,
      32,
      33
    ],
    "image": "assets/products/wheelbarrow.jpg",
    "imageUrls": [
      "assets/products/wheelbarrow.jpg"
    ],
    "sortIndex": 30
  },
  {
    "legacyId": 32,
    "id": 32,
    "name": "Machine Cut Stones (Ndarugo)",
    "brand": "Aggregate",
    "category": "aggregate",
    "cat": "aggregate",
    "price": 75,
    "regularPrice": 75,
    "discountPrice": null,
    "unit": "pc",
    "emoji": "🧱",
    "badge": "hot",
    "rating": 4.7,
    "reviews": 890,
    "description": "High-quality machine cut building stones directly from Ndarugo quarries. Standard size for walling.",
    "variants": {
      "Size": [
        "6x9 (Standard Walling)",
        "4x9 (Partitions)",
        "9x9 (Foundation)"
      ]
    },
    "specs": {
      "Source": "Juja/Ndarugo",
      "Type": "Tuff Stone",
      "Finish": "Machine Cut"
    },
    "features": [
      "Uniform size",
      "Reduces mortar usage",
      "High compressive strength"
    ],
    "related": [
      1,
      3,
      33
    ],
    "image": "assets/products/stones.jpg",
    "imageUrls": [
      "assets/products/stones.jpg"
    ],
    "sortIndex": 31
  },
  {
    "legacyId": 33,
    "id": 33,
    "name": "River Sand - 10 Tonnes",
    "brand": "Aggregate",
    "category": "aggregate",
    "cat": "aggregate",
    "price": 18000,
    "regularPrice": 18000,
    "discountPrice": null,
    "unit": "lorry",
    "emoji": "🏜️",
    "badge": null,
    "rating": 4.5,
    "reviews": 210,
    "description": "Clean, well-graded river sand ideal for concrete mixing, plastering, and screeding. Delivered by tipper.",
    "variants": {
      "Load Size": [
        "10 Tonnes (Fuso)",
        "20 Tonnes (Trailer)"
      ]
    },
    "specs": {
      "Type": "Coarse River Sand",
      "Silt Content": "< 5%",
      "Delivery": "Tipper Truck"
    },
    "features": [
      "Washed and clean",
      "Excellent for plastering",
      "Free from organic matter"
    ],
    "related": [
      1,
      3,
      32
    ],
    "image": "assets/products/sand.jpg",
    "imageUrls": [
      "assets/products/sand.jpg"
    ],
    "sortIndex": 32
  }
];
  const categoryLabels = {
  "cement": "Cement & Concrete",
  "steel": "Steel & Iron",
  "roofing": "Roofing",
  "tiles": "Tiles & Flooring",
  "paint": "Paint",
  "timber": "Timber",
  "plumbing": "Plumbing",
  "electrical": "Electrical",
  "tools": "Tools",
  "aggregate": "Aggregates"
};
  const defaultStockBands = [48, 36, 24, 18, 14, 10];

  function normalizeName(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function defaultStockFor(index) {
    const numericIndex = Number(index);
    if (!Number.isFinite(numericIndex) || numericIndex < 0) {
      return 12;
    }

    return defaultStockBands[numericIndex % defaultStockBands.length];
  }

  const productsWithStock = products.map((product, index) => ({
    ...product,
    stock_quantity: Number(product.stock_quantity || defaultStockFor(index)),
    status: product.status || "active"
  }));

  const byLegacyId = new Map(productsWithStock.map((product) => [Number(product.legacyId), product]));
  const byName = new Map(productsWithStock.map((product) => [normalizeName(product.name), product]));

  function getByLegacyId(id) {
    return byLegacyId.get(Number(id)) || null;
  }

  function getByName(name) {
    return byName.get(normalizeName(name)) || null;
  }

  function toFallbackProduct(product, index) {
    if (!product) {
      return null;
    }

    const resolved = product.legacyId ? getByLegacyId(product.legacyId) : getByName(product.name);
    const item = resolved || product;
    const stockQuantity = Number(item.stock_quantity || defaultStockFor(index));
    const regularPrice = Number(item.regularPrice || item.price || 0);
    const currentPrice = Number(item.discountPrice || item.price || 0);

    return {
      linkId: "legacy-" + (item.legacyId || item.id || index),
      dbId: null,
      legacyId: Number(item.legacyId || item.id || 0),
      name: item.name,
      brand: item.brand || (categoryLabels[item.category || item.cat] || "Jengo Supplies"),
      categorySlug: item.category || item.cat || "",
      categoryName: categoryLabels[item.category || item.cat] || "General",
      description: item.description || (item.name + " is available from the Jengo starter catalog."),
      unit: item.unit || "item",
      currentPrice,
      regularPrice,
      discountPrice: item.discountPrice ? Number(item.discountPrice) : null,
      stock_quantity: Math.max(0, stockQuantity),
      status: item.status || "active",
      image: item.image || "",
      imageUrls: Array.isArray(item.imageUrls) ? item.imageUrls : (item.image ? [item.image] : []),
      isLegacyOnly: true,
      sourceRecord: item
    };
  }

  return {
    products: productsWithStock,
    categoryLabels,
    normalizeName,
    defaultStockFor,
    getByLegacyId,
    getByName,
    toFallbackProduct
  };
});
