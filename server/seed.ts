import { db, runInTransaction } from './db.ts';

interface SeedCategory {
  id: string;
  chapterNumber: string;
  labelEn: string;
  labelFa: string;
  taglineEn: string;
  descriptionEn: string;
  showcaseImage: string;
  materialNote: string;
  sortOrder: number;
}

interface SeedProduct {
  id: string;
  categoryId: string;
  subTypeEn: string;
  subTypeFa: string;
  nameEn: string;
  nameFa: string;
  descriptionEn: string;
  fabricFa: string;
  fitFa: string;
  priceToman: number;
  discountPriceToman: number | null;
  isFeatured: boolean;
  stockNoteFa: string;
  imageUrl: string;
  focusClass: string;
  sizes: string[];
  colors: Array<{ nameFa: string; hex: string; stockPerSize: number }>;
}

const SEED_CATEGORIES: SeedCategory[] = [
  {
    id: 'suits',
    chapterNumber: '01',
    labelEn: 'Tailored Suits',
    labelFa: 'کت و شلوار',
    taglineEn: 'Turkish Formal & Classic Cuts',
    descriptionEn:
      'Wool-blend formal suits from Sarar and Altınyıldız with clean lapel cuts, natural shoulders, and comfortable viscose lining.',
    showcaseImage: '/src/assets/images/gholamian_suits_studio_1796145653416.jpg',
    materialNote: 'Wool Blend · Two-Button & Peak Lapel Cuts',
    sortOrder: 1,
  },
  {
    id: 'shirts',
    chapterNumber: '02',
    labelEn: 'Formal & Sport Shirts',
    labelFa: 'پیراهن رسمی و اسپرت',
    taglineEn: 'Cotton Poplin & Linen Shirts',
    descriptionEn:
      'Breathable cotton poplin dress shirts alongside relaxed linen-cotton sport shirts designed for daily and formal wear.',
    showcaseImage: '/src/assets/images/gholamian_shirts_tshirts_1796145652259.jpg',
    materialNote: '100% Cotton Poplin · Linen Blend',
    sortOrder: 2,
  },
  {
    id: 'tshirts',
    chapterNumber: '03',
    labelEn: 'Crew Neck T-Shirts',
    labelFa: 'تیشرت',
    taglineEn: 'Combed & Heavyweight Cotton Jersey',
    descriptionEn:
      'Regular and slim cotton crew-neck t-shirts with reinforced collars that layer neatly under jackets or wear on their own.',
    showcaseImage: '/src/assets/images/gholamian_shirts_tshirts_1796145652259.jpg',
    materialNote: '100% Combed Cotton · Reinforced Rib Collar',
    sortOrder: 3,
  },
  {
    id: 'trousers',
    chapterNumber: '04',
    labelEn: 'Formal, Chino & Cargo Trousers',
    labelFa: 'شلوار رسمی، کتان و کارگو',
    taglineEn: 'Pleated Wool, Stretch Chino & Cargo',
    descriptionEn:
      'Pleated formal trousers, stretch cotton chinos, and durable cargo pants tailored for balanced fit and everyday comfort.',
    showcaseImage: '/src/assets/images/gholamian_trousers_studio_1796145653561.jpg',
    materialNote: 'Worsted Wool Blend · Stretch Cotton · Heavy Twill',
    sortOrder: 4,
  },
  {
    id: 'outerwear',
    chapterNumber: '05',
    labelEn: 'Jackets & Puffers',
    labelFa: 'کاپشن، کت و پافر',
    taglineEn: 'Wool Jackets, Sport Coats & Puffers',
    descriptionEn:
      'Structured wool jackets, breathable linen sport coats, and insulated winter puffer jackets built for cold weather.',
    showcaseImage: '/src/assets/images/gholamian_outerwear_puffer_1796145653637.jpg',
    materialNote: 'Wool Blend · Insulated Shell · Cotton Linen',
    sortOrder: 5,
  },
  {
    id: 'accessories',
    chapterNumber: '06',
    labelEn: 'Cologne & Leather Belts',
    labelFa: 'عطر و کمربند',
    taglineEn: 'Eau de Parfum & Genuine Leather',
    descriptionEn:
      'Everyday men’s Eau de Parfum fragrances and genuine cowhide leather belts with sturdy metal buckles.',
    showcaseImage: '/src/assets/images/gholamian_cologne_leather_1796145655444.jpg',
    materialNote: 'Eau de Parfum · Full-Grain Cowhide Leather',
    sortOrder: 6,
  },
];

const SEED_PRODUCTS: SeedProduct[] = [
  {
    id: 'suit-charcoal-platinum',
    categoryId: 'suits',
    subTypeEn: 'Formal Suit',
    subTypeFa: 'کت و شلوار رسمی',
    nameEn: 'Sarar Wool Suit',
    nameFa: 'کت و شلوار پشمی سارار',
    descriptionEn:
      'Charcoal two-button wool-blend suit with classic notched lapel, flap pockets, and breathable viscose lining.',
    fabricFa: '۷۰٪ پشم، ۳۰٪ پلی‌استر · آستر ویسکوز',
    fitFa: 'اسلیم فیت · یقه برگردان کلاسیک · دو دکمه',
    priceToman: 18500000,
    discountPriceToman: null,
    isFeatured: true,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/product_sarar_suit.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۴۶', '۴۸', '۵۰', '۵۲', '۵۴'],
    colors: [
      { nameFa: 'ذغالی', hex: '#2B2B2B', stockPerSize: 6 },
      { nameFa: 'مشکی', hex: '#141414', stockPerSize: 4 },
    ],
  },
  {
    id: 'suit-espresso-structured',
    categoryId: 'suits',
    subTypeEn: 'Single-Breasted Suit',
    subTypeFa: 'کت و شلوار رسمی',
    nameEn: 'Altınyıldız Navy Suit',
    nameFa: 'کت و شلوار سرمه‌ای آلتین‌ییلدیز',
    descriptionEn:
      'Dark navy single-breasted suit with standard peak lapel, double back vents, and straight-cut trousers.',
    fabricFa: '۶۵٪ پشم، ۳۵٪ ویسکوز · دوخت صنعتی تمیز',
    fitFa: 'رگولار فیت · یقه انگلیسی · چاک دوطرفه پشت',
    priceToman: 21200000,
    discountPriceToman: 19400000,
    isFeatured: false,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/navy_suit_model_1796257713922.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۴۸', '۵۰', '۵۲', '۵۴'],
    colors: [
      { nameFa: 'سرمه‌ای', hex: '#232B38', stockPerSize: 3 },
      { nameFa: 'قهوه‌ای تیره', hex: '#3B2E26', stockPerSize: 2 },
    ],
  },
  {
    id: 'shirt-ivory-formal',
    categoryId: 'shirts',
    subTypeEn: 'Formal Shirt',
    subTypeFa: 'پیراهن رسمی',
    nameEn: 'Ralph Lauren Dress Shirt',
    nameFa: 'پیراهن سفید رسمی رالف لورن',
    descriptionEn:
      'White cotton poplin dress shirt with classic spread collar, button cuffs, and clean front placket.',
    fabricFa: '۱۰۰٪ نخ پنبه پاپلین · دکمه صدفی',
    fitFa: 'رگولار فیت · یقه کلاسیک رسمی · سرآستین دکمه‌دار',
    priceToman: 3450000,
    discountPriceToman: null,
    isFeatured: true,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/white_dress_shirt_1796257714889.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: [
      { nameFa: 'شیری', hex: '#F3EFE6', stockPerSize: 10 },
      { nameFa: 'سفید', hex: '#FAF9F6', stockPerSize: 8 },
    ],
  },
  {
    id: 'shirt-olive-casual',
    categoryId: 'shirts',
    subTypeEn: 'Casual Shirt',
    subTypeFa: 'پیراهن اسپرت',
    nameEn: 'Mavi Casual Shirt',
    nameFa: 'پیراهن کتان زیتونی ماوی',
    descriptionEn:
      'Olive linen-cotton casual shirt with relaxed collar, regular button front, and comfortable everyday cut.',
    fabricFa: '۵۵٪ لینن، ۴۵٪ نخ پنبه · شست‌وشوی ملایم',
    fitFa: 'آزاد (Relaxed) · یقه برگردان اسپرت · دوخت ساده',
    priceToman: 2980000,
    discountPriceToman: null,
    isFeatured: false,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/olive_casual_shirt_1796257714901.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [
      { nameFa: 'زیتونی', hex: '#5D664B', stockPerSize: 7 },
      { nameFa: 'خاکی', hex: '#B8AD9B', stockPerSize: 5 },
    ],
  },
  {
    id: 'tshirt-charcoal-heavy',
    categoryId: 'tshirts',
    subTypeEn: 'Crew Neck T-Shirt',
    subTypeFa: 'تیشرت یقه گرد',
    nameEn: 'Calvin Klein Crew T-Shirt',
    nameFa: 'تیشرت نخی ذغالی کلوین کلاین',
    descriptionEn:
      'Charcoal cotton crew-neck t-shirt with ribbed neckline, reinforced shoulder seams, and straight hem.',
    fabricFa: '۱۰۰٪ نخ پنبه ضخیم (۲۴۰ گرم) · کش‌بافت یقه',
    fitFa: 'رگولار فیت · یقه گرد · دوخت سرشانه تقویت‌شده',
    priceToman: 1650000,
    discountPriceToman: null,
    isFeatured: true,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/charcoal_crew_tshirt_1796257716578.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colors: [
      { nameFa: 'ذغالی', hex: '#383838', stockPerSize: 12 },
      { nameFa: 'مشکی', hex: '#171614', stockPerSize: 9 },
    ],
  },
  {
    id: 'tshirt-ivory-mercerized',
    categoryId: 'tshirts',
    subTypeEn: 'Essential T-Shirt',
    subTypeFa: 'تیشرت ساده',
    nameEn: 'Gap Cotton T-Shirt',
    nameFa: 'تیشرت نخی شیری گپ',
    descriptionEn:
      'Off-white combed cotton t-shirt with smooth jersey knit, clean crew neckline, and regular fit.',
    fabricFa: '۱۰۰٪ نخ پنبه مرسریزه · بافت نرم و یکدست',
    fitFa: 'راسته استاندارد · یقه گرد ساده · مناسب زیر کت',
    priceToman: 1780000,
    discountPriceToman: null,
    isFeatured: false,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/ivory_crew_tshirt_1796257715856.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['M', 'L', 'XL'],
    colors: [
      { nameFa: 'شیری', hex: '#F2ECE1', stockPerSize: 8 },
      { nameFa: 'طوسی', hex: '#686662', stockPerSize: 5 },
    ],
  },
  {
    id: 'trousers-espresso-formal',
    categoryId: 'trousers',
    subTypeEn: 'Formal Trousers',
    subTypeFa: 'شلوار رسمی',
    nameEn: 'Kiğılı Dress Trousers',
    nameFa: 'شلوار پارچه‌ای پیلی‌دار کیگیلی',
    descriptionEn:
      'Dark brown wool-blend dress trousers with front pleats, side slant pockets, and straight-leg cut.',
    fabricFa: '۶۰٪ پشم، ۴۰٪ پلی‌استر فستونی · آستر زانو',
    fitFa: 'راسته کلاسیک · کمر پیلی‌دار · جیب مورب بغل',
    priceToman: 4850000,
    discountPriceToman: null,
    isFeatured: true,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/product_kigili_trousers.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۴۰', '۴۲', '۴۴', '۴۶', '۴۸'],
    colors: [
      { nameFa: 'قهوه‌ای تیره', hex: '#382B24', stockPerSize: 6 },
      { nameFa: 'مشکی', hex: '#1A1918', stockPerSize: 7 },
    ],
  },
  {
    id: 'trousers-slate-sport',
    categoryId: 'trousers',
    subTypeEn: 'Sport Chino',
    subTypeFa: 'شلوار کتان اسپرت',
    nameEn: 'Dockers Sport Chino',
    nameFa: 'شلوار کتان طوسی داکرز',
    descriptionEn:
      'Slate gray stretch cotton chino with drawstring waist, side pockets, and tapered leg fit.',
    fabricFa: '۹۸٪ نخ کتان، ۲٪ الاستین (کشی)',
    fitFa: 'اسلیم تپر (Tapered) · کمر کش‌دار و بند تنظیم',
    priceToman: 3250000,
    discountPriceToman: null,
    isFeatured: false,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/product_dockers_chino.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۴۰', '۴۲', '۴۴', '۴۶'],
    colors: [
      { nameFa: 'طوسی', hex: '#63686E', stockPerSize: 8 },
      { nameFa: 'سرمه‌ای', hex: '#26303D', stockPerSize: 6 },
    ],
  },
  {
    id: 'trousers-sand-streetwear',
    categoryId: 'trousers',
    subTypeEn: 'Cargo Trousers',
    subTypeFa: 'شلوار کارگو',
    nameEn: "Levi's Cargo Trousers",
    nameFa: 'شلوار کارگو خاکی لیوایز',
    descriptionEn:
      'Sand cotton cargo trousers with double-stitched seams, side flap pockets, and relaxed straight leg.',
    fabricFa: '۱۰۰٪ کتان ضخیم ساده · دوخت دوبل مقاوم',
    fitFa: 'آزاد (Relaxed) · جیب بغل دردار · فاق استاندارد',
    priceToman: 3900000,
    discountPriceToman: 3550000,
    isFeatured: true,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/product_levis_cargo.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۴۰', '۴۲', '۴۴', '۴۶', '۴۸'],
    colors: [
      { nameFa: 'خاکی', hex: '#D4C7B2', stockPerSize: 6 },
      { nameFa: 'زیتونی', hex: '#4B5240', stockPerSize: 5 },
    ],
  },
  {
    id: 'jacket-obsidian-wool',
    categoryId: 'outerwear',
    subTypeEn: 'Wool Jacket',
    subTypeFa: 'کت تک پشمی',
    nameEn: 'Network Wool Jacket',
    nameFa: 'کت تک پشمی مشکی نتورک',
    descriptionEn:
      'Black wool-blend tailored jacket with slim notched lapel, structured shoulders, and two flap pockets.',
    fabricFa: '۷۵٪ پشم، ۲۵٪ پلی‌آمید · آستر کامل',
    fitFa: 'اسلیم فیت · یقه برگردان باریک · دو جیب پاکتی',
    priceToman: 11400000,
    discountPriceToman: null,
    isFeatured: true,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/product_network_jacket.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۴۸', '۵۰', '۵۲', '۵۴'],
    colors: [
      { nameFa: 'مشکی', hex: '#1B1A19', stockPerSize: 5 },
      { nameFa: 'ذغالی', hex: '#343330', stockPerSize: 4 },
    ],
  },
  {
    id: 'jacket-olive-puffer',
    categoryId: 'outerwear',
    subTypeEn: 'Puffer Jacket',
    subTypeFa: 'کاپشن پافر',
    nameEn: 'Columbia Puffer Jacket',
    nameFa: 'کاپشن پافر زیتونی کلمبیا',
    descriptionEn:
      'Olive insulated puffer jacket with wind-resistant matte shell, stand collar, and zippered hand pockets.',
    fabricFa: 'رویه پلی‌استر مقاوم در برابر باد · لایه عایق حرارتی',
    fitFa: 'رگولار فیت · یقه ایستاده · زیپ کامل و جیب زیپ‌دار',
    priceToman: 8950000,
    discountPriceToman: null,
    isFeatured: true,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/product_columbia_puffer.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: [
      { nameFa: 'زیتونی', hex: '#4B4E42', stockPerSize: 4 },
      { nameFa: 'مشکی', hex: '#1C1C1C', stockPerSize: 6 },
    ],
  },
  {
    id: 'jacket-olive-overshirt',
    categoryId: 'outerwear',
    subTypeEn: 'Sport Jacket',
    subTypeFa: 'کت تک اسپرت',
    nameEn: 'Damat Linen Sport Jacket',
    nameFa: 'کت اسپرت کتان زیتونی دامات',
    descriptionEn:
      'Olive linen-cotton unstructured sport jacket with patch pockets and natural lightweight drape.',
    fabricFa: '۶۰٪ لینن، ۴۰٪ نخ پنبه · نیم‌آستر تنفس‌پذیر',
    fitFa: 'رگولار فیت · یقه برگردان · جیب روکار اسپرت',
    priceToman: 7600000,
    discountPriceToman: null,
    isFeatured: false,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/olive_sport_jacket_1796257717567.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۴۸', '۵۰', '۵۲'],
    colors: [{ nameFa: 'زیتونی', hex: '#525C3E', stockPerSize: 5 }],
  },
  {
    id: 'acc-amber-cologne',
    categoryId: 'accessories',
    subTypeEn: 'Eau de Parfum',
    subTypeFa: 'ادوکلن مردانه',
    nameEn: 'Calvin Klein Eau de Parfum',
    nameFa: 'ادوکلن مردانه کلوین کلاین',
    descriptionEn:
      'Woody amber men’s Eau de Parfum featuring sandalwood, warm amber, and fresh bergamot notes.',
    fabricFa: 'رایحه چوب صندل، کهربا و ترنج · غلظت EDP',
    fitFa: 'پخش بوی متعادل · مناسب استفاده روزانه و رسمی',
    priceToman: 5400000,
    discountPriceToman: null,
    isFeatured: true,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/product_ck_cologne.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۵۰ میل', '۱۰۰ میل'],
    colors: [{ nameFa: 'کهربایی', hex: '#8B5A2B', stockPerSize: 9 }],
  },
  {
    id: 'acc-leather-belt',
    categoryId: 'accessories',
    subTypeEn: 'Leather Belt',
    subTypeFa: 'کمربند چرم طبیعی',
    nameEn: 'Tommy Hilfiger Leather Belt',
    nameFa: 'کمربند چرم قهوه‌ای تامی هیلفیگر',
    descriptionEn:
      'Genuine full-grain leather belt with stitched edges and brushed metal buckle for formal and casual trousers.',
    fabricFa: '۱۰۰٪ چرم طبیعی گاوی · سگک فلزی ساده',
    fitFa: 'پهنای ۳.۵ سانتی‌متر · دوخت لبه‌دار ساده',
    priceToman: 2450000,
    discountPriceToman: null,
    isFeatured: false,
    stockNoteFa: 'موجود',
    imageUrl: '/src/assets/images/product_tommy_belt.jpg',
    focusClass: 'origin-center scale-100',
    sizes: ['۹۵ سانت', '۱۰۵ سانت', '۱۱۵ سانت'],
    colors: [
      { nameFa: 'قهوه‌ای', hex: '#5A3A24', stockPerSize: 7 },
      { nameFa: 'مشکی', hex: '#1C1B1A', stockPerSize: 6 },
    ],
  },
];

const CATALOG_NORMALIZATION_KEY = 'catalog_normalization_v1';
const CATALOG_UNIQUE_IMAGES_KEY = 'catalog_unique_images_v1';

export function syncSeededCatalogNormalizationV1() {
  const doneRow = db
    .prepare(`SELECT value FROM store_settings WHERE key = ?`)
    .get(CATALOG_NORMALIZATION_KEY) as { value: string } | undefined;
  if (doneRow?.value === 'done') {
    return;
  }

  runInTransaction(() => {
    const updateCat = db.prepare(`
      UPDATE categories
      SET label_en = ?, label_fa = ?, tagline_en = ?, description_en = ?, material_note = ?
      WHERE id = ?
    `);
    for (const c of SEED_CATEGORIES) {
      updateCat.run(
        c.labelEn,
        c.labelFa,
        c.taglineEn,
        c.descriptionEn,
        c.materialNote,
        c.id
      );
    }

    const updateProduct = db.prepare(`
      UPDATE products
      SET sub_type_en = ?, sub_type_fa = ?, name_en = ?, name_fa = ?,
          description_en = ?, fabric_fa = ?, fit_fa = ?, stock_note_fa = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `);
    const updateVariantColor = db.prepare(`
      UPDATE product_variants
      SET color_name_fa = ?
      WHERE product_id = ? AND color_hex = ? AND sku LIKE 'GH-%'
    `);

    for (const p of SEED_PRODUCTS) {
      updateProduct.run(
        p.subTypeEn,
        p.subTypeFa,
        p.nameEn,
        p.nameFa,
        p.descriptionEn,
        p.fabricFa,
        p.fitFa,
        p.stockNoteFa,
        p.id
      );
      for (const col of p.colors) {
        updateVariantColor.run(col.nameFa, p.id, col.hex);
      }
    }

    db.prepare(
      `INSERT OR REPLACE INTO store_settings (key, value, updated_at)
       VALUES (?, 'done', datetime('now'))`
    ).run(CATALOG_NORMALIZATION_KEY);
  });
}

export function syncSeededProductImagesV1() {
  const doneRow = db
    .prepare(`SELECT value FROM store_settings WHERE key = ?`)
    .get(CATALOG_UNIQUE_IMAGES_KEY) as { value: string } | undefined;
  if (doneRow?.value === 'done') {
    return;
  }

  runInTransaction(() => {
    const updatePrimaryImage = db.prepare(`
      UPDATE product_images
      SET url = ?, focus_class = ?
      WHERE product_id = ? AND is_primary = 1
    `);

    for (const p of SEED_PRODUCTS) {
      updatePrimaryImage.run(p.imageUrl, p.focusClass, p.id);
    }

    db.prepare(
      `INSERT OR REPLACE INTO store_settings (key, value, updated_at)
       VALUES (?, 'done', datetime('now'))`
    ).run(CATALOG_UNIQUE_IMAGES_KEY);
  });
}

export function seedInitialCatalogIfEmpty() {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number };
  if (countRow && countRow.cnt > 0) {
    syncSeededCatalogNormalizationV1();
    syncSeededProductImagesV1();
    return;
  }

  runInTransaction(() => {
    const insertCat = db.prepare(`
      INSERT INTO categories (
        id, chapter_number, label_en, label_fa, tagline_en, description_en, showcase_image, material_note, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const c of SEED_CATEGORIES) {
      insertCat.run(
        c.id,
        c.chapterNumber,
        c.labelEn,
        c.labelFa,
        c.taglineEn,
        c.descriptionEn,
        c.showcaseImage,
        c.materialNote,
        c.sortOrder
      );
    }

    const insertProduct = db.prepare(`
      INSERT INTO products (
        id, category_id, sub_type_en, sub_type_fa, name_en, name_fa, description_en,
        fabric_fa, fit_fa, price_toman, discount_price_toman, is_active, is_featured,
        is_archived, stock_note_fa, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?, ?)
    `);

    const insertImage = db.prepare(`
      INSERT INTO product_images (product_id, url, focus_class, is_primary, sort_order)
      VALUES (?, ?, ?, 1, 0)
    `);

    const insertVariant = db.prepare(`
      INSERT INTO product_variants (
        product_id, size, color_name_fa, color_hex, sku, stock_qty, low_stock_threshold, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, 3, 1)
    `);

    const insertMovement = db.prepare(`
      INSERT INTO inventory_movements (
        variant_id, product_id, delta_qty, previous_qty, new_qty, reason, reference_id
      ) VALUES (?, ?, ?, 0, ?, 'initial_seed', 'SEED')
    `);

    SEED_PRODUCTS.forEach((p, productIdx) => {
      insertProduct.run(
        p.id,
        p.categoryId,
        p.subTypeEn,
        p.subTypeFa,
        p.nameEn,
        p.nameFa,
        p.descriptionEn,
        p.fabricFa,
        p.fitFa,
        p.priceToman,
        p.discountPriceToman,
        p.isFeatured ? 1 : 0,
        p.stockNoteFa,
        productIdx + 1
      );

      insertImage.run(p.id, p.imageUrl, p.focusClass);

      p.colors.forEach((col, colorIdx) => {
        p.sizes.forEach((size, sizeIdx) => {
          const sku = `GH-${p.id.toUpperCase()}-C${colorIdx + 1}-S${sizeIdx + 1}`;
          // Make one variant low-stock intentionally for realistic admin alerts
          const stockQty =
            productIdx === 1 && colorIdx === 1 && sizeIdx === 0 ? 2 : col.stockPerSize;
          const res = insertVariant.run(
            p.id,
            size,
            col.nameFa,
            col.hex,
            sku,
            stockQty
          );
          const variantId = Number(res.lastInsertRowid);
          insertMovement.run(variantId, p.id, stockQty, stockQty);
        });
      });
    });

    const insertDiscount = db.prepare(`
      INSERT OR IGNORE INTO discount_codes (code, percent_off, max_uses, min_order_toman, is_active)
      VALUES (?, ?, ?, ?, 1)
    `);
    insertDiscount.run('GHOLAMIAN10', 10, 500, 1000000);
    insertDiscount.run('WELCOME5', 5, 1000, 0);

    const setDone = db.prepare(
      `INSERT OR REPLACE INTO store_settings (key, value, updated_at)
       VALUES (?, 'done', datetime('now'))`
    );
    setDone.run(CATALOG_NORMALIZATION_KEY);
    setDone.run(CATALOG_UNIQUE_IMAGES_KEY);
  });
}
