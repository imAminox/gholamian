export type CategoryId =
  | 'suits'
  | 'shirts'
  | 'tshirts'
  | 'trousers'
  | 'outerwear'
  | 'accessories';

export interface CategoryInfo {
  id: CategoryId;
  chapterNumber: string;
  labelEn: string;
  labelFa: string;
  taglineEn: string;
  descriptionEn: string;
  showcaseImage: string;
  materialNote: string;
}

export interface Product {
  id: string;
  category: CategoryId;
  subTypeEn: string;
  subTypeFa: string;
  nameEn: string;
  nameFa: string;
  priceToman: number;
  sizes: string[];
  fabricFa: string;
  fitFa: string;
  descriptionEn: string;
  imageUrl: string;
  imageFocusClass: string;
  featured?: boolean;
  stockNoteFa: string;
}

export const HERO_RACK_IMAGE = '/src/assets/images/gholamian_hero_rack_1796145652338.jpg';

export const CATEGORIES: CategoryInfo[] = [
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
  },
];

export const PRODUCTS: Product[] = [
  // SUITS (Turkish Brands)
  {
    id: 'suit-charcoal-platinum',
    category: 'suits',
    subTypeEn: 'Formal Suit',
    subTypeFa: 'کت و شلوار رسمی',
    nameEn: 'Sarar Wool Suit',
    nameFa: 'کت و شلوار پشمی سارار',
    priceToman: 18500000,
    sizes: ['۴۶', '۴۸', '۵۰', '۵۲', '۵۴'],
    fabricFa: '۷۰٪ پشم، ۳۰٪ پلی‌استر · آستر ویسکوز',
    fitFa: 'اسلیم فیت · یقه برگردان کلاسیک · دو دکمه',
    descriptionEn:
      'Charcoal two-button wool-blend suit with classic notched lapel, flap pockets, and breathable viscose lining.',
    imageUrl: '/src/assets/images/product_sarar_suit.jpg',
    imageFocusClass: 'origin-center scale-100',
    featured: true,
    stockNoteFa: 'موجود',
  },
  {
    id: 'suit-espresso-structured',
    category: 'suits',
    subTypeEn: 'Single-Breasted Suit',
    subTypeFa: 'کت و شلوار رسمی',
    nameEn: 'Altınyıldız Navy Suit',
    nameFa: 'کت و شلوار سرمه‌ای آلتین‌ییلدیز',
    priceToman: 21200000,
    sizes: ['۴۸', '۵۰', '۵۲', '۵۴'],
    fabricFa: '۶۵٪ پشم، ۳۵٪ ویسکوز · دوخت صنعتی تمیز',
    fitFa: 'رگولار فیت · یقه انگلیسی · چاک دوطرفه پشت',
    descriptionEn:
      'Dark navy single-breasted suit with standard peak lapel, double back vents, and straight-cut trousers.',
    imageUrl: '/src/assets/images/navy_suit_model_1796257713922.jpg',
    imageFocusClass: 'origin-center scale-100',
    stockNoteFa: 'موجود',
  },

  // FORMAL & CASUAL SHIRTS (American & Turkish Brands)
  {
    id: 'shirt-ivory-formal',
    category: 'shirts',
    subTypeEn: 'Formal Shirt',
    subTypeFa: 'پیراهن رسمی',
    nameEn: 'Ralph Lauren Dress Shirt',
    nameFa: 'پیراهن سفید رسمی رالف لورن',
    priceToman: 3450000,
    sizes: ['M', 'L', 'XL', 'XXL'],
    fabricFa: '۱۰۰٪ نخ پنبه پاپلین · دکمه صدفی',
    fitFa: 'رگولار فیت · یقه کلاسیک رسمی · سرآستین دکمه‌دار',
    descriptionEn:
      'White cotton poplin dress shirt with classic spread collar, button cuffs, and clean front placket.',
    imageUrl: '/src/assets/images/white_dress_shirt_1796257714889.jpg',
    imageFocusClass: 'origin-center scale-100',
    featured: true,
    stockNoteFa: 'موجود',
  },
  {
    id: 'shirt-olive-casual',
    category: 'shirts',
    subTypeEn: 'Casual Shirt',
    subTypeFa: 'پیراهن اسپرت',
    nameEn: 'Mavi Casual Shirt',
    nameFa: 'پیراهن کتان زیتونی ماوی',
    priceToman: 2980000,
    sizes: ['S', 'M', 'L', 'XL'],
    fabricFa: '۵۵٪ لینن، ۴۵٪ نخ پنبه · شست‌وشوی ملایم',
    fitFa: 'آزاد (Relaxed) · یقه برگردان اسپرت · دوخت ساده',
    descriptionEn:
      'Olive linen-cotton casual shirt with relaxed collar, regular button front, and comfortable everyday cut.',
    imageUrl: '/src/assets/images/olive_casual_shirt_1796257714901.jpg',
    imageFocusClass: 'origin-center scale-100',
    stockNoteFa: 'موجود',
  },

  // T-SHIRTS (American Brands)
  {
    id: 'tshirt-charcoal-heavy',
    category: 'tshirts',
    subTypeEn: 'Crew Neck T-Shirt',
    subTypeFa: 'تیشرت یقه گرد',
    nameEn: 'Calvin Klein Crew T-Shirt',
    nameFa: 'تیشرت نخی ذغالی کلوین کلاین',
    priceToman: 1650000,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    fabricFa: '۱۰۰٪ نخ پنبه ضخیم (۲۴۰ گرم) · کش‌بافت یقه',
    fitFa: 'رگولار فیت · یقه گرد · دوخت سرشانه تقویت‌شده',
    descriptionEn:
      'Charcoal cotton crew-neck t-shirt with ribbed neckline, reinforced shoulder seams, and straight hem.',
    imageUrl: '/src/assets/images/charcoal_crew_tshirt_1796257716578.jpg',
    imageFocusClass: 'origin-center scale-100',
    featured: true,
    stockNoteFa: 'موجود',
  },
  {
    id: 'tshirt-ivory-mercerized',
    category: 'tshirts',
    subTypeEn: 'Essential T-Shirt',
    subTypeFa: 'تیشرت ساده',
    nameEn: 'Gap Cotton T-Shirt',
    nameFa: 'تیشرت نخی شیری گپ',
    priceToman: 1780000,
    sizes: ['M', 'L', 'XL'],
    fabricFa: '۱۰۰٪ نخ پنبه مرسریزه · بافت نرم و یکدست',
    fitFa: 'راسته استاندارد · یقه گرد ساده · مناسب زیر کت',
    descriptionEn:
      'Off-white combed cotton t-shirt with smooth jersey knit, clean crew neckline, and regular fit.',
    imageUrl: '/src/assets/images/ivory_crew_tshirt_1796257715856.jpg',
    imageFocusClass: 'origin-center scale-100',
    stockNoteFa: 'موجود',
  },

  // TROUSERS (Turkish & American Brands)
  {
    id: 'trousers-espresso-formal',
    category: 'trousers',
    subTypeEn: 'Formal Trousers',
    subTypeFa: 'شلوار رسمی',
    nameEn: 'Kiğılı Dress Trousers',
    nameFa: 'شلوار پارچه‌ای پیلی‌دار کیگیلی',
    priceToman: 4850000,
    sizes: ['۴۰', '۴۲', '۴۴', '۴۶', '۴۸'],
    fabricFa: '۶۰٪ پشم، ۴۰٪ پلی‌استر فستونی · آستر زانو',
    fitFa: 'راسته کلاسیک · کمر پیلی‌دار · جیب مورب بغل',
    descriptionEn:
      'Dark brown wool-blend dress trousers with front pleats, side slant pockets, and straight-leg cut.',
    imageUrl: '/src/assets/images/product_kigili_trousers.jpg',
    imageFocusClass: 'origin-center scale-100',
    featured: true,
    stockNoteFa: 'موجود',
  },
  {
    id: 'trousers-slate-sport',
    category: 'trousers',
    subTypeEn: 'Sport Chino',
    subTypeFa: 'شلوار کتان اسپرت',
    nameEn: 'Dockers Sport Chino',
    nameFa: 'شلوار کتان طوسی داکرز',
    priceToman: 3250000,
    sizes: ['۴۰', '۴۲', '۴۴', '۴۶'],
    fabricFa: '۹۸٪ نخ کتان، ۲٪ الاستین (کشی)',
    fitFa: 'اسلیم تپر (Tapered) · کمر کش‌دار و بند تنظیم',
    descriptionEn:
      'Slate gray stretch cotton chino with drawstring waist, side pockets, and tapered leg fit.',
    imageUrl: '/src/assets/images/product_dockers_chino.jpg',
    imageFocusClass: 'origin-center scale-100',
    stockNoteFa: 'موجود',
  },
  {
    id: 'trousers-sand-streetwear',
    category: 'trousers',
    subTypeEn: 'Cargo Trousers',
    subTypeFa: 'شلوار کارگو',
    nameEn: "Levi's Cargo Trousers",
    nameFa: 'شلوار کارگو خاکی لیوایز',
    priceToman: 3900000,
    sizes: ['۴۰', '۴۲', '۴۴', '۴۶', '۴۸'],
    fabricFa: '۱۰۰٪ کتان ضخیم ساده · دوخت دوبل مقاوم',
    fitFa: 'آزاد (Relaxed) · جیب بغل دردار · فاق استاندارد',
    descriptionEn:
      'Sand cotton cargo trousers with double-stitched seams, side flap pockets, and relaxed straight leg.',
    imageUrl: '/src/assets/images/product_levis_cargo.jpg',
    imageFocusClass: 'origin-center scale-100',
    featured: true,
    stockNoteFa: 'موجود',
  },

  // JACKETS & PUFFER JACKETS (Turkish & American Brands)
  {
    id: 'jacket-obsidian-wool',
    category: 'outerwear',
    subTypeEn: 'Wool Jacket',
    subTypeFa: 'کت تک پشمی',
    nameEn: 'Network Wool Jacket',
    nameFa: 'کت تک پشمی مشکی نتورک',
    priceToman: 11400000,
    sizes: ['۴۸', '۵۰', '۵۲', '۵۴'],
    fabricFa: '۷۵٪ پشم، ۲۵٪ پلی‌آمید · آستر کامل',
    fitFa: 'اسلیم فیت · یقه برگردان باریک · دو جیب پاکتی',
    descriptionEn:
      'Black wool-blend tailored jacket with slim notched lapel, structured shoulders, and two flap pockets.',
    imageUrl: '/src/assets/images/product_network_jacket.jpg',
    imageFocusClass: 'origin-center scale-100',
    featured: true,
    stockNoteFa: 'موجود',
  },
  {
    id: 'jacket-olive-puffer',
    category: 'outerwear',
    subTypeEn: 'Puffer Jacket',
    subTypeFa: 'کاپشن پافر',
    nameEn: 'Columbia Puffer Jacket',
    nameFa: 'کاپشن پافر زیتونی کلمبیا',
    priceToman: 8950000,
    sizes: ['M', 'L', 'XL', 'XXL'],
    fabricFa: 'رویه پلی‌استر مقاوم در برابر باد · لایه عایق حرارتی',
    fitFa: 'رگولار فیت · یقه ایستاده · زیپ کامل و جیب زیپ‌دار',
    descriptionEn:
      'Olive insulated puffer jacket with wind-resistant matte shell, stand collar, and zippered hand pockets.',
    imageUrl: '/src/assets/images/product_columbia_puffer.jpg',
    imageFocusClass: 'origin-center scale-100',
    featured: true,
    stockNoteFa: 'موجود',
  },
  {
    id: 'jacket-olive-overshirt',
    category: 'outerwear',
    subTypeEn: 'Sport Jacket',
    subTypeFa: 'کت تک اسپرت',
    nameEn: 'Damat Linen Sport Jacket',
    nameFa: 'کت اسپرت کتان زیتونی دامات',
    priceToman: 7600000,
    sizes: ['۴۸', '۵۰', '۵۲'],
    fabricFa: '۶۰٪ لینن، ۴۰٪ نخ پنبه · نیم‌آستر تنفس‌پذیر',
    fitFa: 'رگولار فیت · یقه برگردان · جیب روکار اسپرت',
    descriptionEn:
      'Olive linen-cotton unstructured sport jacket with patch pockets and natural lightweight drape.',
    imageUrl: '/src/assets/images/olive_sport_jacket_1796257717567.jpg',
    imageFocusClass: 'origin-center scale-100',
    stockNoteFa: 'موجود',
  },

  // COLOGNE & BELTS (American Brands)
  {
    id: 'acc-amber-cologne',
    category: 'accessories',
    subTypeEn: 'Eau de Parfum',
    subTypeFa: 'ادوکلن مردانه',
    nameEn: 'Calvin Klein Eau de Parfum',
    nameFa: 'ادوکلن مردانه کلوین کلاین',
    priceToman: 5400000,
    sizes: ['۵۰ میل', '۱۰۰ میل'],
    fabricFa: 'رایحه چوب صندل، کهربا و ترنج · غلظت EDP',
    fitFa: 'پخش بوی متعادل · مناسب استفاده روزانه و رسمی',
    descriptionEn:
      'Woody amber men’s Eau de Parfum featuring sandalwood, warm amber, and fresh bergamot notes.',
    imageUrl: '/src/assets/images/product_ck_cologne.jpg',
    imageFocusClass: 'origin-center scale-100',
    featured: true,
    stockNoteFa: 'موجود',
  },
  {
    id: 'acc-leather-belt',
    category: 'accessories',
    subTypeEn: 'Leather Belt',
    subTypeFa: 'کمربند چرم طبیعی',
    nameEn: 'Tommy Hilfiger Leather Belt',
    nameFa: 'کمربند چرم قهوه‌ای تامی هیلفیگر',
    priceToman: 2450000,
    sizes: ['۹۵ سانت', '۱۰۵ سانت', '۱۱۵ سانت'],
    fabricFa: '۱۰۰٪ چرم طبیعی گاوی · سگک فلزی ساده',
    fitFa: 'پهنای ۳.۵ سانتی‌متر · دوخت لبه‌دار ساده',
    descriptionEn:
      'Genuine full-grain leather belt with stitched edges and brushed metal buckle for formal and casual trousers.',
    imageUrl: '/src/assets/images/product_tommy_belt.jpg',
    imageFocusClass: 'origin-center scale-100',
    stockNoteFa: 'موجود',
  },
];
