"use client";

/**
 * Dedicated, UNIQUE pastel-circle logo system for Personal Inflation Tracker items.
 *
 * Contract:
 *   • Every single item in the 114-item Iranian food bank AND every non-food
 *     catalog preset has its own unique, non-duplicate, item-accurate logo key
 *     (`emblem`), true-to-life pastel palette (`bg`, `ink`), and clean minimal
 *     vector silhouette (plus a crisp distinguishing seal for close varieties
 *     such as the 7 rice varieties, 4 Iranian breads, 3 chicken cuts, and
 *     iPhone 17 vs 18).
 *   • Zero wrong fallbacks: generic basket is used ONLY for unknown custom
 *     items that don't match any known catalog entry or keyword.
 */

import { FOOD_BANK_CATEGORIES, findFoodCatalogItem, normalizeFoodName } from "@/features/inflation/foodCatalog";

export type InflationEmblemKind =
  // ── Non-food presets (auto / tech / home) ──
  | "engine_oil"
  | "hydraulic_oil"
  | "gearbox_oil"
  | "tire_pair"
  | "iphone17"
  | "iphone18"
  | "appliance"
  | "tech"
  | "brand_item"
  | "cleaning"
  // ── 1. میوه‌ها (22) ──
  | "fruit_apple"
  | "fruit_orange"
  | "fruit_banana"
  | "fruit_tangerine"
  | "fruit_watermelon"
  | "fruit_melon"
  | "fruit_cantaloupe"
  | "fruit_grape"
  | "fruit_pomegranate"
  | "fruit_peach"
  | "fruit_nectarine"
  | "fruit_kiwi"
  | "fruit_date"
  | "fruit_cherry"
  | "fruit_sour_cherry"
  | "fruit_pear"
  | "fruit_apricot"
  | "fruit_sweet_lemon"
  | "fruit_strawberry"
  | "fruit_grapefruit"
  | "fruit_plum"
  | "fruit_shablon"
  // ── 2. سبزیجات و صیفی‌جات (20) ──
  | "veg_potato"
  | "veg_onion"
  | "veg_tomato"
  | "veg_cucumber"
  | "veg_eggplant"
  | "veg_carrot"
  | "veg_lettuce"
  | "veg_bell_pepper"
  | "veg_zucchini"
  | "veg_garlic"
  | "veg_green_bean"
  | "veg_white_cabbage"
  | "veg_red_cabbage"
  | "veg_cauliflower"
  | "veg_celery"
  | "veg_mushroom"
  | "veg_pumpkin"
  | "veg_radish"
  | "veg_turnip"
  | "veg_beet"
  // ── 3. سبزی‌های خوردن و سبزی‌های آشپزی (12) ──
  | "herb_mixed"
  | "herb_parsley"
  | "herb_cilantro"
  | "herb_chive"
  | "herb_dill"
  | "herb_basil"
  | "herb_mint"
  | "herb_scallion"
  | "herb_cress"
  | "herb_spinach"
  | "herb_chard"
  | "herb_fenugreek"
  // ── 4. حبوبات (10) ──
  | "legume_lentil"
  | "legume_pinto"
  | "legume_chickpea"
  | "legume_red_bean"
  | "legume_split_pea"
  | "legume_white_bean"
  | "legume_mung"
  | "legume_black_eyed"
  | "legume_fava"
  | "legume_red_lentil"
  // ── 5. برنج، غلات و نان (18) ──
  | "rice_ir_1"
  | "rice_ir_2"
  | "rice_hashemi"
  | "rice_tarom"
  | "rice_anbarbo"
  | "rice_pakistani"
  | "rice_foreign"
  | "bread_sangak"
  | "bread_barbari"
  | "bread_lavash"
  | "bread_taftoon"
  | "grain_pasta"
  | "grain_ash_noodle"
  | "grain_polow_noodle"
  | "grain_wheat_flour"
  | "grain_bulgur"
  | "grain_barley"
  | "grain_oats"
  // ── 6. گوشت و محصولات پروتئینی (10) ──
  | "protein_lamb"
  | "protein_beef"
  | "protein_minced"
  | "protein_chicken_whole"
  | "protein_chicken_thigh"
  | "protein_chicken_breast"
  | "protein_fish"
  | "protein_shrimp"
  | "protein_egg"
  | "protein_turkey"
  // ── 7. لبنیات (8) ──
  | "dairy_milk"
  | "dairy_yogurt"
  | "dairy_cheese"
  | "dairy_doogh"
  | "dairy_butter"
  | "dairy_cream"
  | "dairy_kashk"
  | "dairy_strained_yogurt"
  // ── 8. روغن، قند، شکر و سایر مواد غذایی (14) ──
  | "other_liquid_oil"
  | "other_solid_oil"
  | "other_tomato_paste"
  | "other_sugar_cube"
  | "other_sugar"
  | "other_tea"
  | "other_honey"
  | "other_walnut"
  | "other_almond"
  | "other_pistachio"
  | "other_raisin"
  | "other_spice"
  | "other_saffron"
  | "other_salt"
  // ── Fallback ONLY for truly unknown custom items ──
  | "generic";

export type InflationCatalogGroup =
  | "fruits"
  | "vegetables"
  | "herbs"
  | "legumes"
  | "rice_grains_bread"
  | "protein"
  | "dairy"
  | "oils_sugar_other"
  | "auto"
  | "tech_home";

export type InflationCatalogPreset = {
  key: string;
  name: string;
  categoryName: string;
  unit: string;
  group: InflationCatalogGroup;
  emblem: InflationEmblemKind;
  keywords: string;
  brandHint?: string;
};

export const INFLATION_CATALOG_GROUPS: { key: InflationCatalogGroup; label: string }[] = [
  { key: "fruits", label: "میوه‌ها" },
  { key: "vegetables", label: "سبزیجات و صیفی‌جات" },
  { key: "herbs", label: "سبزی‌های خوردن و آشپزی" },
  { key: "legumes", label: "حبوبات" },
  { key: "rice_grains_bread", label: "برنج، غلات و نان" },
  { key: "protein", label: "گوشت و پروتئین" },
  { key: "dairy", label: "لبنیات" },
  { key: "oils_sugar_other", label: "روغن، قند و سایر" },
  { key: "auto", label: "خودرو و روغن" },
  { key: "tech_home", label: "موبایل، برند و خانه" },
];

/** Exact 1:1 mapping from every food-bank catalog key to its unique emblem key. */
const FOOD_KEY_TO_EMBLEM: Record<string, InflationEmblemKind> = {
  // 1. میوه‌ها
  fruits_1: "fruit_apple",
  fruits_2: "fruit_orange",
  fruits_3: "fruit_banana",
  fruits_4: "fruit_tangerine",
  fruits_5: "fruit_watermelon",
  fruits_6: "fruit_melon",
  fruits_7: "fruit_cantaloupe",
  fruits_8: "fruit_grape",
  fruits_9: "fruit_pomegranate",
  fruits_10: "fruit_peach",
  fruits_11: "fruit_nectarine",
  fruits_12: "fruit_kiwi",
  fruits_13: "fruit_date",
  fruits_14: "fruit_cherry",
  fruits_15: "fruit_sour_cherry",
  fruits_16: "fruit_pear",
  fruits_17: "fruit_apricot",
  fruits_18: "fruit_sweet_lemon",
  fruits_19: "fruit_strawberry",
  fruits_20: "fruit_grapefruit",
  fruits_21: "fruit_plum",
  fruits_22: "fruit_shablon",
  // 2. سبزیجات و صیفی‌جات
  vegetables_1: "veg_potato",
  vegetables_2: "veg_onion",
  vegetables_3: "veg_tomato",
  vegetables_4: "veg_cucumber",
  vegetables_5: "veg_eggplant",
  vegetables_6: "veg_carrot",
  vegetables_7: "veg_lettuce",
  vegetables_8: "veg_bell_pepper",
  vegetables_9: "veg_zucchini",
  vegetables_10: "veg_garlic",
  vegetables_11: "veg_green_bean",
  vegetables_12: "veg_white_cabbage",
  vegetables_13: "veg_red_cabbage",
  vegetables_14: "veg_cauliflower",
  vegetables_15: "veg_celery",
  vegetables_16: "veg_mushroom",
  vegetables_17: "veg_pumpkin",
  vegetables_18: "veg_radish",
  vegetables_19: "veg_turnip",
  vegetables_20: "veg_beet",
  // 3. سبزی‌های خوردن و سبزی‌های آشپزی
  herbs_1: "herb_mixed",
  herbs_2: "herb_parsley",
  herbs_3: "herb_cilantro",
  herbs_4: "herb_chive",
  herbs_5: "herb_dill",
  herbs_6: "herb_basil",
  herbs_7: "herb_mint",
  herbs_8: "herb_scallion",
  herbs_9: "herb_cress",
  herbs_10: "herb_spinach",
  herbs_11: "herb_chard",
  herbs_12: "herb_fenugreek",
  // 4. حبوبات
  legumes_1: "legume_lentil",
  legumes_2: "legume_pinto",
  legumes_3: "legume_chickpea",
  legumes_4: "legume_red_bean",
  legumes_5: "legume_split_pea",
  legumes_6: "legume_white_bean",
  legumes_7: "legume_mung",
  legumes_8: "legume_black_eyed",
  legumes_9: "legume_fava",
  legumes_10: "legume_red_lentil",
  // 5. برنج، غلات و نان
  rice_grains_bread_1: "rice_ir_1",
  rice_grains_bread_2: "rice_ir_2",
  rice_grains_bread_3: "rice_hashemi",
  rice_grains_bread_4: "rice_tarom",
  rice_grains_bread_5: "rice_anbarbo",
  rice_grains_bread_6: "rice_pakistani",
  rice_grains_bread_7: "rice_foreign",
  rice_grains_bread_8: "bread_sangak",
  rice_grains_bread_9: "bread_barbari",
  rice_grains_bread_10: "bread_lavash",
  rice_grains_bread_11: "bread_taftoon",
  rice_grains_bread_12: "grain_pasta",
  rice_grains_bread_13: "grain_ash_noodle",
  rice_grains_bread_14: "grain_polow_noodle",
  rice_grains_bread_15: "grain_wheat_flour",
  rice_grains_bread_16: "grain_bulgur",
  rice_grains_bread_17: "grain_barley",
  rice_grains_bread_18: "grain_oats",
  // 6. گوشت و محصولات پروتئینی
  protein_1: "protein_lamb",
  protein_2: "protein_beef",
  protein_3: "protein_minced",
  protein_4: "protein_chicken_whole",
  protein_5: "protein_chicken_thigh",
  protein_6: "protein_chicken_breast",
  protein_7: "protein_fish",
  protein_8: "protein_shrimp",
  protein_9: "protein_egg",
  protein_10: "protein_turkey",
  // 7. لبنیات
  dairy_1: "dairy_milk",
  dairy_2: "dairy_yogurt",
  dairy_3: "dairy_cheese",
  dairy_4: "dairy_doogh",
  dairy_5: "dairy_butter",
  dairy_6: "dairy_cream",
  dairy_7: "dairy_kashk",
  dairy_8: "dairy_strained_yogurt",
  // 8. روغن، قند، شکر و سایر مواد غذایی
  oils_sugar_other_1: "other_liquid_oil",
  oils_sugar_other_2: "other_solid_oil",
  oils_sugar_other_3: "other_tomato_paste",
  oils_sugar_other_4: "other_sugar_cube",
  oils_sugar_other_5: "other_sugar",
  oils_sugar_other_6: "other_tea",
  oils_sugar_other_7: "other_honey",
  oils_sugar_other_8: "other_walnut",
  oils_sugar_other_9: "other_almond",
  oils_sugar_other_10: "other_pistachio",
  oils_sugar_other_11: "other_raisin",
  oils_sugar_other_12: "other_spice",
  oils_sugar_other_13: "other_saffron",
  oils_sugar_other_14: "other_salt",
};

const FOOD_BANK_PRESETS: InflationCatalogPreset[] = FOOD_BANK_CATEGORIES.flatMap((cat) =>
  cat.items.map((item) => ({
    key: item.key,
    name: item.name,
    categoryName: cat.name,
    unit: item.unit,
    group: cat.key as InflationCatalogGroup,
    emblem: FOOD_KEY_TO_EMBLEM[item.key] ?? "generic",
    keywords: [item.name, cat.name, item.unit, ...(item.aliases ?? [])].join(" "),
    brandHint: item.packHint,
  })),
);

const NON_FOOD_PRESETS: InflationCatalogPreset[] = [
  {
    key: "engine_oil",
    name: "روغن موتور",
    categoryName: "سوخت و نگهداری خودرو",
    unit: "لیتر",
    group: "auto",
    emblem: "engine_oil",
    keywords: "روغن موتور بهران ایرانول اسپیدی پارس کاسترول توتال شل موبیل لیکومولی 10w40 5w30",
    brandHint: "مثلاً ایرانول رویال، بهران سوپر پیشتاز یا کاسترول",
  },
  {
    key: "hydraulic_oil",
    name: "روغن هیدرولیک",
    categoryName: "سوخت و نگهداری خودرو",
    unit: "لیتر",
    group: "auto",
    emblem: "hydraulic_oil",
    keywords: "روغن هیدرولیک فرمان ATF بهران ایرانول پارس",
    brandHint: "مثلاً بهران هیدرولیک یا ATF",
  },
  {
    key: "gearbox_oil",
    name: "روغن گیربکس",
    categoryName: "سوخت و نگهداری خودرو",
    unit: "لیتر",
    group: "auto",
    emblem: "gearbox_oil",
    keywords: "روغن گیربکس واسکازین دنده اتوماتیک دستی CVT",
    brandHint: "مثلاً واسکازین 75W80 یا روغن گیربکس اتومات",
  },
  {
    key: "tire_pair",
    name: "لاستیک خودرو (جفت)",
    categoryName: "سوخت و نگهداری خودرو",
    unit: "جفت",
    group: "auto",
    emblem: "tire_pair",
    keywords: "لاستیک تایر جفت بارز کویر یزد میشلن هانکوک کومهو نکسن یوکوهاما رینگ",
    brandHint: "مثلاً بارز، کویر تایر، هانکوک یا میشلن",
  },
  {
    key: "cleaning",
    name: "شوینده و بهداشتی",
    categoryName: "شوینده و بهداشتی",
    unit: "عدد",
    group: "tech_home",
    emblem: "cleaning",
    keywords: "مایع ظرفشویی لباسشویی پودر شامپو صابون دستمال کاغذی پرسیل تاید اکتیو",
    brandHint: "مثلاً پرسیل، اکتیو یا تاژ",
  },
  {
    key: "iphone17",
    name: "آیفون ۱۷",
    categoryName: "ارتباطات و اینترنت",
    unit: "عدد",
    group: "tech_home",
    emblem: "iphone17",
    keywords: "آیفون 17 ۱۷ اپل Apple iPhone Pro Max گوشی موبایل",
    brandHint: "مثلاً iPhone 17 Pro Max 256GB",
  },
  {
    key: "iphone18",
    name: "آیفون ۱۸",
    categoryName: "ارتباطات و اینترنت",
    unit: "عدد",
    group: "tech_home",
    emblem: "iphone18",
    keywords: "آیفون 18 ۱۸ اپل Apple iPhone Pro Max گوشی موبایل",
    brandHint: "مثلاً iPhone 18 Pro Max 256GB",
  },
  {
    key: "appliance",
    name: "لوازم خانه",
    categoryName: "لوازم خانه",
    unit: "عدد",
    group: "tech_home",
    emblem: "appliance",
    keywords: "لوازم خانگی یخچال فریزر ماشین لباسشویی ظرفشویی تلویزیون کولر گازی جاروبرقی بوش ال‌جی سامسونگ اسنوا دوو",
    brandHint: "مثلاً یخچال سامسونگ، لباسشویی بوش یا تلویزیون ال‌جی",
  },
  {
    key: "brand_item",
    name: "کالای برند / دیجیتال",
    categoryName: "لوازم خانه",
    unit: "عدد",
    group: "tech_home",
    emblem: "brand_item",
    keywords: "برند سامسونگ سونی شیائومی لپ‌تاپ مک‌بوک تبلت ساعت هوشمند ایرپاد",
    brandHint: "نام برند و مدل دقیق را در عنوان یا یادداشت بنویسید",
  },
];

export const INFLATION_CATALOG_PRESETS: InflationCatalogPreset[] = [
  ...FOOD_BANK_PRESETS,
  ...NON_FOOD_PRESETS,
];

type GlyphFamily =
  | "engine_oil"
  | "hydraulic_oil"
  | "gearbox_oil"
  | "tire_pair"
  | "phone"
  | "appliance"
  | "tech"
  | "brand"
  | "cleaning"
  | "apple"
  | "citrus"
  | "banana"
  | "watermelon"
  | "melon"
  | "grape"
  | "pomegranate"
  | "stone_fruit"
  | "kiwi"
  | "date"
  | "cherry"
  | "pear"
  | "strawberry"
  | "potato"
  | "onion"
  | "tomato"
  | "cucumber"
  | "eggplant"
  | "carrot"
  | "leafy"
  | "pepper"
  | "garlic"
  | "pod"
  | "cabbage"
  | "cauliflower"
  | "celery"
  | "mushroom"
  | "pumpkin"
  | "root_veg"
  | "herb_sprig"
  | "herb_bundle"
  | "scallion"
  | "bean"
  | "rice_bowl"
  | "bread_oval"
  | "bread_round"
  | "pasta"
  | "noodle_bowl"
  | "flour_bag"
  | "grain_wheat"
  | "meat_cut"
  | "minced"
  | "chicken_whole"
  | "drumstick"
  | "breast"
  | "fish"
  | "shrimp"
  | "egg"
  | "milk_bottle"
  | "yogurt_tub"
  | "cheese_wedge"
  | "doogh_bottle"
  | "butter_block"
  | "cream_cup"
  | "kashk_jar"
  | "oil_bottle"
  | "oil_can"
  | "paste_can"
  | "sugar_cube"
  | "sugar_bag"
  | "tea_cup"
  | "honey_jar"
  | "walnut"
  | "almond"
  | "pistachio"
  | "raisin"
  | "spice_jar"
  | "saffron"
  | "salt_shaker"
  | "generic";

type MarkSpec = {
  bg: string;
  ink: string;
  glyph: GlyphFamily;
  badge?: string;
};

/**
 * Unique visual specification for every single emblem key.
 * Colors are true-to-life, soft pastel backgrounds with high-contrast inks.
 */
const MARK_SPECS: Record<InflationEmblemKind, MarkSpec> = {
  // ── Non-food ──
  engine_oil: { bg: "#fef3c7", ink: "#b45309", glyph: "engine_oil" },
  hydraulic_oil: { bg: "#e0f2fe", ink: "#0369a1", glyph: "hydraulic_oil" },
  gearbox_oil: { bg: "#cffafe", ink: "#0e7490", glyph: "gearbox_oil" },
  tire_pair: { bg: "#e2e8f0", ink: "#334155", glyph: "tire_pair" },
  iphone17: { bg: "#dbeafe", ink: "#1d4ed8", glyph: "phone", badge: "۱۷" },
  iphone18: { bg: "#e0e7ff", ink: "#3730a3", glyph: "phone", badge: "۱۸" },
  appliance: { bg: "#f5ebe4", ink: "#8b4c24", glyph: "appliance" },
  tech: { bg: "#e0f2fe", ink: "#1e40af", glyph: "tech" },
  brand_item: { bg: "#ecfdf5", ink: "#047857", glyph: "brand" },
  cleaning: { bg: "#ccfbf1", ink: "#0f766e", glyph: "cleaning" },

  // ── 1. میوه‌ها (22 unique) ──
  fruit_apple: { bg: "#fee2e2", ink: "#dc2626", glyph: "apple" },
  fruit_orange: { bg: "#ffedd5", ink: "#ea580c", glyph: "citrus" },
  fruit_banana: { bg: "#fef9c3", ink: "#a16207", glyph: "banana" },
  fruit_tangerine: { bg: "#fed7aa", ink: "#c2410c", glyph: "citrus", badge: "نا" },
  fruit_watermelon: { bg: "#dcfce7", ink: "#b91c1c", glyph: "watermelon" },
  fruit_melon: { bg: "#fef3c7", ink: "#b45309", glyph: "melon" },
  fruit_cantaloupe: { bg: "#ecfccb", ink: "#4d7c0f", glyph: "melon", badge: "طا" },
  fruit_grape: { bg: "#ede9fe", ink: "#6d28d9", glyph: "grape" },
  fruit_pomegranate: { bg: "#ffe4e6", ink: "#be123c", glyph: "pomegranate" },
  fruit_peach: { bg: "#ffedd5", ink: "#e11d48", glyph: "stone_fruit" },
  fruit_nectarine: { bg: "#fecdd3", ink: "#9f1239", glyph: "stone_fruit", badge: "شل" },
  fruit_kiwi: { bg: "#d9f99d", ink: "#3f6212", glyph: "kiwi" },
  fruit_date: { bg: "#f5e6d8", ink: "#6c3f1c", glyph: "date" },
  fruit_cherry: { bg: "#fce7f3", ink: "#be123c", glyph: "cherry" },
  fruit_sour_cherry: { bg: "#ffe4e6", ink: "#881337", glyph: "cherry", badge: "آل" },
  fruit_pear: { bg: "#ecfccb", ink: "#65a30d", glyph: "pear" },
  fruit_apricot: { bg: "#fef3c7", ink: "#d97706", glyph: "stone_fruit", badge: "زر" },
  fruit_sweet_lemon: { bg: "#fef9c3", ink: "#854d0e", glyph: "citrus", badge: "لش" },
  fruit_strawberry: { bg: "#ffe4e6", ink: "#e11d48", glyph: "strawberry" },
  fruit_grapefruit: { bg: "#fecdd3", ink: "#c2410c", glyph: "citrus", badge: "گف" },
  fruit_plum: { bg: "#f3e8ff", ink: "#7e22ce", glyph: "stone_fruit", badge: "آلو" },
  fruit_shablon: { bg: "#fae8ff", ink: "#86198f", glyph: "stone_fruit", badge: "شب" },

  // ── 2. سبزیجات و صیفی‌جات (20 unique) ──
  veg_potato: { bg: "#f5ebe0", ink: "#9c6644", glyph: "potato" },
  veg_onion: { bg: "#fef3c7", ink: "#92400e", glyph: "onion" },
  veg_tomato: { bg: "#fee2e2", ink: "#ef4444", glyph: "tomato" },
  veg_cucumber: { bg: "#dcfce7", ink: "#15803d", glyph: "cucumber" },
  veg_eggplant: { bg: "#f3e8ff", ink: "#581c87", glyph: "eggplant" },
  veg_carrot: { bg: "#ffedd5", ink: "#ea580c", glyph: "carrot" },
  veg_lettuce: { bg: "#d9f99d", ink: "#3f6212", glyph: "leafy" },
  veg_bell_pepper: { bg: "#fef08a", ink: "#b45309", glyph: "pepper" },
  veg_zucchini: { bg: "#bbf7d0", ink: "#166534", glyph: "cucumber", badge: "کد" },
  veg_garlic: { bg: "#f1f5f9", ink: "#475569", glyph: "garlic" },
  veg_green_bean: { bg: "#d1fae5", ink: "#047857", glyph: "pod" },
  veg_white_cabbage: { bg: "#f0fdf4", ink: "#166534", glyph: "cabbage" },
  veg_red_cabbage: { bg: "#fae8ff", ink: "#86198f", glyph: "cabbage", badge: "قر" },
  veg_cauliflower: { bg: "#f8fafc", ink: "#334155", glyph: "cauliflower" },
  veg_celery: { bg: "#dcfce7", ink: "#15803d", glyph: "celery" },
  veg_mushroom: { bg: "#f3f4f6", ink: "#52525b", glyph: "mushroom" },
  veg_pumpkin: { bg: "#fed7aa", ink: "#c2410c", glyph: "pumpkin" },
  veg_radish: { bg: "#ffe4e6", ink: "#be123c", glyph: "root_veg" },
  veg_turnip: { bg: "#f3e8ff", ink: "#6b21a8", glyph: "root_veg", badge: "شل" },
  veg_beet: { bg: "#fce7f3", ink: "#9d174d", glyph: "root_veg", badge: "چغ" },

  // ── 3. سبزی‌های خوردن و سبزی‌های آشپزی (12 unique) ──
  herb_mixed: { bg: "#dcfce7", ink: "#166534", glyph: "herb_bundle" },
  herb_parsley: { bg: "#d1fae5", ink: "#059669", glyph: "herb_sprig", badge: "جع" },
  herb_cilantro: { bg: "#ecfccb", ink: "#4d7c0f", glyph: "herb_sprig", badge: "گش" },
  herb_chive: { bg: "#d9f99d", ink: "#3f6212", glyph: "scallion", badge: "تر" },
  herb_dill: { bg: "#ccfbf1", ink: "#0f766e", glyph: "herb_sprig", badge: "شو" },
  herb_basil: { bg: "#bbf7d0", ink: "#14532d", glyph: "leafy", badge: "ری" },
  herb_mint: { bg: "#a7f3d0", ink: "#065f46", glyph: "herb_sprig", badge: "نع" },
  herb_scallion: { bg: "#dcfce7", ink: "#15803d", glyph: "scallion" },
  herb_cress: { bg: "#d1fae5", ink: "#047857", glyph: "herb_sprig", badge: "شا" },
  herb_spinach: { bg: "#bbf7d0", ink: "#166534", glyph: "leafy", badge: "اس" },
  herb_chard: { bg: "#dcfce7", ink: "#065f46", glyph: "leafy", badge: "بچ" },
  herb_fenugreek: { bg: "#ecfccb", ink: "#365314", glyph: "herb_sprig", badge: "شن" },

  // ── 4. حبوبات (10 unique) ──
  legume_lentil: { bg: "#ecfccb", ink: "#4d7c0f", glyph: "bean", badge: "عد" },
  legume_pinto: { bg: "#f5ebe0", ink: "#7f4f24", glyph: "bean", badge: "چی" },
  legume_chickpea: { bg: "#fef3c7", ink: "#a16207", glyph: "bean", badge: "نخ" },
  legume_red_bean: { bg: "#fee2e2", ink: "#991b1b", glyph: "bean", badge: "قر" },
  legume_split_pea: { bg: "#fef9c3", ink: "#ca8a04", glyph: "bean", badge: "لپ" },
  legume_white_bean: { bg: "#f1f5f9", ink: "#475569", glyph: "bean", badge: "سف" },
  legume_mung: { bg: "#dcfce7", ink: "#15803d", glyph: "bean", badge: "ما" },
  legume_black_eyed: { bg: "#f3f4f6", ink: "#374151", glyph: "bean", badge: "چش" },
  legume_fava: { bg: "#d1fae5", ink: "#065f46", glyph: "pod", badge: "با" },
  legume_red_lentil: { bg: "#ffedd5", ink: "#c2410c", glyph: "bean", badge: "دا" },

  // ── 5. برنج، غلات و نان (18 unique) ──
  rice_ir_1: { bg: "#fef3c7", ink: "#92400e", glyph: "rice_bowl", badge: "۱" },
  rice_ir_2: { bg: "#fef9c3", ink: "#a16207", glyph: "rice_bowl", badge: "۲" },
  rice_hashemi: { bg: "#ecfdf5", ink: "#047857", glyph: "rice_bowl", badge: "هـ" },
  rice_tarom: { bg: "#f0f9ff", ink: "#0369a1", glyph: "rice_bowl", badge: "ط" },
  rice_anbarbo: { bg: "#fff7ed", ink: "#c2410c", glyph: "rice_bowl", badge: "ع" },
  rice_pakistani: { bg: "#e0f2fe", ink: "#0284c7", glyph: "rice_bowl", badge: "پ" },
  rice_foreign: { bg: "#f1f5f9", ink: "#334155", glyph: "rice_bowl", badge: "خ" },
  bread_sangak: { bg: "#f5ebe0", ink: "#7c4a1d", glyph: "bread_oval", badge: "سن" },
  bread_barbari: { bg: "#fef3c7", ink: "#b45309", glyph: "bread_oval", badge: "بر" },
  bread_lavash: { bg: "#ffedd5", ink: "#9a3412", glyph: "bread_round", badge: "لو" },
  bread_taftoon: { bg: "#fde68a", ink: "#92400e", glyph: "bread_round", badge: "تف" },
  grain_pasta: { bg: "#fef08a", ink: "#a16207", glyph: "pasta" },
  grain_ash_noodle: { bg: "#f5ebe4", ink: "#78350f", glyph: "noodle_bowl", badge: "آش" },
  grain_polow_noodle: { bg: "#ffedd5", ink: "#b45309", glyph: "noodle_bowl", badge: "پل" },
  grain_wheat_flour: { bg: "#f8fafc", ink: "#64748b", glyph: "flour_bag" },
  grain_bulgur: { bg: "#fef3c7", ink: "#854d0e", glyph: "grain_wheat", badge: "بل" },
  grain_barley: { bg: "#ecfccb", ink: "#65a30d", glyph: "grain_wheat", badge: "جو" },
  grain_oats: { bg: "#f5ebe0", ink: "#6c584c", glyph: "grain_wheat", badge: "جپ" },

  // ── 6. گوشت و محصولات پروتئینی (10 unique) ──
  protein_lamb: { bg: "#fee2e2", ink: "#b91c1c", glyph: "meat_cut", badge: "گف" },
  protein_beef: { bg: "#fecaca", ink: "#7f1d1d", glyph: "meat_cut", badge: "گس" },
  protein_minced: { bg: "#ffe4e6", ink: "#be123c", glyph: "minced" },
  protein_chicken_whole: { bg: "#ffedd5", ink: "#b45309", glyph: "chicken_whole" },
  protein_chicken_thigh: { bg: "#fed7aa", ink: "#9a3412", glyph: "drumstick" },
  protein_chicken_breast: { bg: "#fef3c7", ink: "#a16207", glyph: "breast" },
  protein_fish: { bg: "#e0f2fe", ink: "#0284c7", glyph: "fish" },
  protein_shrimp: { bg: "#ffe4e6", ink: "#ea580c", glyph: "shrimp" },
  protein_egg: { bg: "#fef9c3", ink: "#b45309", glyph: "egg" },
  protein_turkey: { bg: "#f5ebe4", ink: "#78350f", glyph: "chicken_whole", badge: "بق" },

  // ── 7. لبنیات (8 unique) ──
  dairy_milk: { bg: "#e0f2fe", ink: "#0284c7", glyph: "milk_bottle" },
  dairy_yogurt: { bg: "#f0f9ff", ink: "#0369a1", glyph: "yogurt_tub" },
  dairy_cheese: { bg: "#fef9c3", ink: "#a16207", glyph: "cheese_wedge" },
  dairy_doogh: { bg: "#cffafe", ink: "#0e7490", glyph: "doogh_bottle" },
  dairy_butter: { bg: "#fef3c7", ink: "#ca8a04", glyph: "butter_block" },
  dairy_cream: { bg: "#fce7f3", ink: "#be185d", glyph: "cream_cup" },
  dairy_kashk: { bg: "#f1f5f9", ink: "#334155", glyph: "kashk_jar" },
  dairy_strained_yogurt: { bg: "#e0f2fe", ink: "#1e40af", glyph: "yogurt_tub", badge: "چک" },

  // ── 8. روغن، قند، شکر و سایر مواد غذایی (14 unique) ──
  other_liquid_oil: { bg: "#fef9c3", ink: "#ca8a04", glyph: "oil_bottle" },
  other_solid_oil: { bg: "#fef3c7", ink: "#92400e", glyph: "oil_can" },
  other_tomato_paste: { bg: "#fee2e2", ink: "#dc2626", glyph: "paste_can" },
  other_sugar_cube: { bg: "#f8fafc", ink: "#475569", glyph: "sugar_cube" },
  other_sugar: { bg: "#f1f5f9", ink: "#334155", glyph: "sugar_bag" },
  other_tea: { bg: "#ffedd5", ink: "#9a3412", glyph: "tea_cup" },
  other_honey: { bg: "#fef3c7", ink: "#d97706", glyph: "honey_jar" },
  other_walnut: { bg: "#f5ebe4", ink: "#78350f", glyph: "walnut" },
  other_almond: { bg: "#ffedd5", ink: "#b45309", glyph: "almond" },
  other_pistachio: { bg: "#dcfce7", ink: "#15803d", glyph: "pistachio" },
  other_raisin: { bg: "#f3e8ff", ink: "#6b21a8", glyph: "raisin" },
  other_spice: { bg: "#fed7aa", ink: "#c2410c", glyph: "spice_jar" },
  other_saffron: { bg: "#ffe4e6", ink: "#be123c", glyph: "saffron" },
  other_salt: { bg: "#e2e8f0", ink: "#334155", glyph: "salt_shaker" },

  // ── Fallback ──
  generic: { bg: "#f1f5f9", ink: "#475569", glyph: "generic" },
};

function normMatch(raw?: string | null): string {
  return (raw ?? "")
    .replace(/[\u064A\u0649]/g, "\u06CC")
    .replace(/\u0643/g, "\u06A9")
    .replace(/[\u200c\u200f\u200e\u200b]/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Resolve any item name (+ optional category) to its unique emblem key.
 * Priority:
 *   1. Exact / alias match against the 114-item Iranian food bank.
 *   2. Exact non-food keyword rules (auto oils, tires, iPhone 17/18, appliances, cleaning).
 *   3. Exact Persian food keyword matching (for user-created custom variations).
 *   4. Generic shopping basket ONLY when nothing matches.
 */
export function detectInflationEmblem(name?: string | null, categoryName?: string | null): InflationEmblemKind {
  // 1. Exact food-bank catalog match (guarantees 114/114 unique, accurate logos)
  const catalogMatch = findFoodCatalogItem(name);
  if (catalogMatch && FOOD_KEY_TO_EMBLEM[catalogMatch.key]) {
    return FOOD_KEY_TO_EMBLEM[catalogMatch.key];
  }

  const n = normMatch(name);
  const combined = normMatch(`${name ?? ""} ${categoryName ?? ""}`);
  if (!combined) return "generic";

  // 2. Auto / Tech / Home (check BEFORE food oil so "روغن موتور" never gets cooking oil!)
  if (/هیدرولیک|فرمان|atf/.test(combined)) return "hydraulic_oil";
  if (/گیربکس|واسکازین|دنده/.test(combined)) return "gearbox_oil";
  if (/روغن موتور|بهران|ایرانول|کاسترول|توتال|اسپیدی|لیکومولی/.test(combined)) return "engine_oil";
  if (/لاستیک|تایر|رینگ/.test(combined)) return "tire_pair";

  if (/(آیفون|iphone)\s*(18|۱۸)/.test(combined)) return "iphone18";
  if (/آیفون|iphone|گوشی|موبایل|سامسونگ|شیائومی|اپل/.test(combined)) return "iphone17";
  if (/لپ|مک بوک|تبلت|کامپیوتر|مانیتور|ایرپاد|کنسول/.test(combined)) return "tech";
  if (/لوازم خانه|لوازم خانگی|یخچال|لباسشویی|ظرفشویی|تلویزیون|کولر|جارو|اجاق|فرش|مبل/.test(combined)) {
    return "appliance";
  }
  if (/شوینده|شامپو|صابون|پودر|بهداشتی/.test(combined)) return "cleaning";
  if (/برند|سونی|بوش|ال جی|دوو/.test(combined)) return "brand_item";

  // 3. Specific name fallbacks for custom variants
  const normCompact = normalizeFoodName(name);
  if (normCompact.includes("عنبربو")) return "rice_anbarbo";
  if (normCompact.includes("پاکستانی")) return "rice_pakistani";
  if (normCompact.includes("هاشمی")) return "rice_hashemi";
  if (normCompact.includes("طارم")) return "rice_tarom";
  if (normCompact.includes("برنج")) return "rice_ir_1";

  if (/زعفران/.test(n)) return "other_saffron";
  if (/پسته/.test(n)) return "other_pistachio";
  if (/گردو/.test(n)) return "other_walnut";
  if (/بادام/.test(n)) return "other_almond";
  if (/کشمش/.test(n)) return "other_raisin";
  if (/عسل/.test(n)) return "other_honey";
  if (/چای|قهوه|نسکافه|دمنوش/.test(n)) return "other_tea";
  if (/رب/.test(n)) return "other_tomato_paste";
  if (/روغن جامد/.test(n)) return "other_solid_oil";
  if (/روغن/.test(n)) return "other_liquid_oil";
  if (/شکر/.test(n)) return "other_sugar";
  if (/قند/.test(n)) return "other_sugar_cube";
  if (/نمک/.test(n)) return "other_salt";
  if (/ادویه|زردچوبه|فلفل سیاه/.test(n)) return "other_spice";

  if (/تخم/.test(n)) return "protein_egg";
  if (/میگو/.test(n)) return "protein_shrimp";
  if (/ماهی/.test(n)) return "protein_fish";
  if (/بوقلمون/.test(n)) return "protein_turkey";
  if (/سینه مرغ/.test(n)) return "protein_chicken_breast";
  if (/ران مرغ/.test(n)) return "protein_chicken_thigh";
  if (/مرغ/.test(n)) return "protein_chicken_whole";
  if (/چرخ کرده|چرخکرده/.test(n)) return "protein_minced";
  if (/گوساله/.test(n)) return "protein_beef";
  if (/گوشت|گوسفندی/.test(n)) return "protein_lamb";

  if (/دوغ/.test(n)) return "dairy_doogh";
  if (/کشک/.test(n)) return "dairy_kashk";
  if (/خامه/.test(n)) return "dairy_cream";
  if (/کره/.test(n)) return "dairy_butter";
  if (/پنیر/.test(n)) return "dairy_cheese";
  if (/ماست چکیده/.test(n)) return "dairy_strained_yogurt";
  if (/ماست/.test(n)) return "dairy_yogurt";
  if (/شیر/.test(n)) return "dairy_milk";

  if (/سیر/.test(n)) return "veg_garlic";
  if (/پیازچه/.test(n)) return "herb_scallion";
  if (/پیاز/.test(n)) return "veg_onion";
  if (/سیب زمینی/.test(n)) return "veg_potato";
  if (/سیب/.test(n)) return "fruit_apple";
  if (/گوجه/.test(n)) return "veg_tomato";
  if (/خیار/.test(n)) return "veg_cucumber";
  if (/بادمجان/.test(n)) return "veg_eggplant";
  if (/هویج/.test(n)) return "veg_carrot";

  return "generic";
}

function renderGlyph(glyph: GlyphFamily) {
  switch (glyph) {
    case "engine_oil":
      return (
        <>
          <path d="M8 5h4v2.5l4.5 3V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V9.5L8 7.5V5Z" />
          <path d="M12 12.5c1.4 1.6 2.1 2.7 2.1 3.7a2.1 2.1 0 1 1-4.2 0c0-1 .7-2.1 2.1-3.7Z" />
        </>
      );
    case "hydraulic_oil":
      return (
        <>
          <rect x="6.5" y="7" width="11" height="13" rx="2" />
          <path d="M9.5 4h5v3h-5z" />
          <path d="M12 11v5M9.5 13.5h5" />
        </>
      );
    case "gearbox_oil":
      return (
        <>
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 4.5v2M12 17.5v2M4.5 12h2M17.5 12h2M6.7 6.7l1.4 1.4M15.9 15.9l1.4 1.4M17.3 6.7l-1.4 1.4M8.1 15.9l-1.4 1.4" />
        </>
      );
    case "tire_pair":
      return (
        <>
          <circle cx="10" cy="13" r="6" />
          <circle cx="10" cy="13" r="2.2" />
          <path d="M14.5 7.2A6 6 0 0 1 19 13a6 6 0 0 1-3.4 5.4" />
        </>
      );
    case "phone":
      return (
        <>
          <rect x="7" y="3.5" width="10" height="17" rx="2.4" />
          <path d="M10.5 6.2h3" />
          <path d="M10.5 17.8h3" />
        </>
      );
    case "appliance":
      return (
        <>
          <rect x="5" y="4.5" width="14" height="15" rx="2.2" />
          <path d="M5 8.5h14" />
          <circle cx="12" cy="14" r="2.8" />
        </>
      );
    case "tech":
      return (
        <>
          <rect x="4.5" y="6" width="15" height="10" rx="1.8" />
          <path d="M3 18.5h18" />
        </>
      );
    case "brand":
      return (
        <>
          <path d="M12 4.5 19 8v4c0 4-2.8 6.8-7 8-4.2-1.2-7-4-7-8V8l7-3.5Z" />
          <path d="m9.5 12.2 1.8 1.8 3.5-3.6" />
        </>
      );
    case "cleaning":
      return (
        <>
          <path d="M9 5h5v2.5l2 2.5v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-9l1-2.5V5Z" />
          <path d="M14 5.5h3.5M18.5 5v2M17.5 6h2" />
        </>
      );
    case "apple":
      return (
        <>
          <path d="M12 7c2.8-2.2 6.5-.3 6.5 3.6 0 4-2.5 7.9-5 7.9-.8 0-1.1-.3-1.5-.3s-.7.3-1.5.3c-2.5 0-5-3.9-5-7.9C5.5 6.7 9.2 4.8 12 7Z" />
          <path d="M12 7c0-1.8 1-3 2.5-3.3" />
        </>
      );
    case "citrus":
      return (
        <>
          <circle cx="12" cy="12.5" r="6.8" />
          <path d="M12 5.7c0-1.2.8-2.1 2-2.2" />
          <path d="M12 12.5 16 9M12 12.5v5.5" />
        </>
      );
    case "banana":
      return (
        <>
          <path d="M6.5 15.5c4.5 2.5 9.8.6 12-4.8.4-1-.4-2.3-1.2-3.2-.6 3.5-4.3 6.3-8.6 6.2-1.2 0-2.5.4-2.2 1.8Z" />
          <path d="M17.3 7.5 18 5.2" />
        </>
      );
    case "watermelon":
      return (
        <>
          <path d="M4.5 11.5a7.5 7.5 0 0 0 15 0H4.5Z" />
          <path d="M9.5 14v.2M12 15v.2M14.5 14v.2" />
        </>
      );
    case "melon":
      return (
        <>
          <ellipse cx="12" cy="12" rx="7.5" ry="6" />
          <path d="M6 9.5c2.5 1.8 9.5 1.8 12 0M6 14.5c2.5-1.8 9.5-1.8 12 0" />
        </>
      );
    case "grape":
      return (
        <>
          <circle cx="9.5" cy="10" r="2" />
          <circle cx="14.5" cy="10" r="2" />
          <circle cx="12" cy="14" r="2" />
          <circle cx="9.5" cy="17.5" r="1.8" />
          <circle cx="14.5" cy="17.5" r="1.8" />
          <path d="M12 8V4.5c1.5 0 2.5.6 3 1.5" />
        </>
      );
    case "pomegranate":
      return (
        <>
          <circle cx="12" cy="13.5" r="6" />
          <path d="M9.5 8 10.5 5l1.5 2 1.5-2 1 3" />
          <path d="M10.5 13h.1M13.5 13h.1M12 15.5h.1" />
        </>
      );
    case "stone_fruit":
      return (
        <>
          <path d="M12 7.5c3.5-2 6.8.7 6.8 4.4 0 4-3 7.6-6.8 7.6s-6.8-3.6-6.8-7.6c0-3.7 3.3-6.4 6.8-4.4Z" />
          <path d="M12 7.5v12" />
        </>
      );
    case "kiwi":
      return (
        <>
          <circle cx="12" cy="12" r="7" />
          <ellipse cx="12" cy="12" rx="2.4" ry="2.8" />
          <path d="M12 7.2v.4M16.5 12h-.4M12 16.8v-.4M7.5 12h.4" />
        </>
      );
    case "date":
      return (
        <>
          <ellipse cx="12" cy="12" rx="4.5" ry="7" transform="rotate(-25 12 12)" />
          <path d="M10.5 9.5c1.2 1.5 2 3 2.5 5" />
        </>
      );
    case "cherry":
      return (
        <>
          <circle cx="8.5" cy="15.8" r="3" />
          <circle cx="15.8" cy="15.8" r="3" />
          <path d="M8.5 12.8C9.2 8.5 12 6.2 12 5c0 1.2 3 3.5 3.8 7.8" />
        </>
      );
    case "pear":
      return (
        <>
          <path d="M12 6.5c1.5 0 2.5 1.8 2.8 4.1.5 1.4 2.2 2.4 2.2 4.6a5 5 0 0 1-10 0c0-2.2 1.7-3.2 2.2-4.6.3-2.3 1.3-4.1 2.8-4.1Z" />
          <path d="M12 6.5V4" />
        </>
      );
    case "strawberry":
      return (
        <>
          <path d="M7.5 9.5C7.5 14 10 18.5 12 19.5c2-1 4.5-5.5 4.5-10a4.5 4.5 0 0 0-9 0Z" />
          <path d="M9.5 6.5 12 8.5l2.5-2M12 5v3" />
        </>
      );
    case "potato":
      return (
        <>
          <path d="M5.5 13.5c0-3.8 3-6.5 7-6.5 3.5 0 6 2 6 5.2 0 3.5-2.8 5.8-6.8 5.8-3.5 0-6.2-1.8-6.2-4.5Z" />
          <path d="M9.5 11.5h.1M14.5 13h.1M11.5 15h.1" />
        </>
      );
    case "onion":
      return (
        <>
          <path d="M12 5c0 2.5-5.5 5-5.5 9a5.5 5.5 0 0 0 11 0c0-4-5.5-6.5-5.5-9Z" />
          <path d="M12 9.5v9.5M9.5 12.5c0 2 .8 4.5 2.5 6" />
        </>
      );
    case "tomato":
      return (
        <>
          <circle cx="12" cy="13.2" r="6.2" />
          <path d="M9.5 7.5 12 9l2.5-1.5M12 5.5V9" />
        </>
      );
    case "cucumber":
      return (
        <>
          <rect x="4.5" y="9" width="15" height="6" rx="3" transform="rotate(-25 12 12)" />
          <path d="M9 13h.1M12 11.8h.1M15 10.6h.1" />
        </>
      );
    case "eggplant":
      return (
        <>
          <path d="M13.5 7.5c2 0 4 2.8 4 6 0 3.5-2.2 6-5.2 6-2.8 0-4.8-2-4.8-4.5 0-2.8 3.2-4.2 6-7.5Z" />
          <path d="M11.5 7.5c1-1.5 2.8-2.2 4-1.5" />
        </>
      );
    case "carrot":
      return (
        <>
          <path d="M7 18.5 15.5 9.5a3 3 0 0 0-4.2-4.2L7 18.5Z" />
          <path d="M15.5 6.5 18 4M16 9l2.8-.5" />
        </>
      );
    case "leafy":
      return (
        <>
          <path d="M6.5 18c0-6.5 4.5-11.5 11.5-12-0.5 7-5.5 11.5-11.5 12Z" />
          <path d="M6.5 18 13.5 11" />
        </>
      );
    case "pepper":
      return (
        <>
          <path d="M8.5 8.5c-2 0-3 1.8-3 4.2 0 3.8 2 6.8 4.2 6.8.8 0 1.5-.4 2.3-.4s1.5.4 2.3.4c2.2 0 4.2-3 4.2-6.8 0-2.4-1-4.2-3-4.2-1.2 0-2 .6-3.5.6s-2.3-.6-3.5-.6Z" />
          <path d="M12 8.5V5.5c0-.8.8-1.5 1.5-1.5" />
        </>
      );
    case "garlic":
      return (
        <>
          <path d="M12 5c0 2.5-5.5 4.8-5.5 9.2 0 2.8 2.4 4.8 5.5 4.8s5.5-2 5.5-4.8C17.5 9.8 12 7.5 12 5Z" />
          <path d="M12 5v14M9.5 10.5c-.5 2.5-.5 6 1 8.2M14.5 10.5c.5 2.5.5 6-1 8.2" />
        </>
      );
    case "pod":
      return (
        <>
          <path d="M6 17.5C7 11 11.5 7 18 6.5c-.5 6.5-4.5 10.5-12 11Z" />
          <circle cx="10.2" cy="13.5" r="1.1" />
          <circle cx="13.6" cy="10.4" r="1.1" />
        </>
      );
    case "cabbage":
      return (
        <>
          <circle cx="12" cy="12.5" r="6.8" />
          <path d="M8.5 14.5c2-1.5 5-1.5 7 0M9 10.5c2 1.2 4 1.2 6 0" />
        </>
      );
    case "cauliflower":
      return (
        <>
          <path d="M7.5 13.5a2.5 2.5 0 0 1 1-4.8 3 3 0 0 1 5.6-1.2 3 3 0 0 1 3.4 4.6 2.5 2.5 0 0 1-1 3.4H7.5Z" />
          <path d="M10.5 15.5v3.5M13.5 15.5v3.5" />
        </>
      );
    case "celery":
      return (
        <>
          <path d="M8.5 19V7.5M12 19V6.5M15.5 19V7.5" />
          <path d="M8.5 7.5 7 5M12 6.5 12 4.5M15.5 7.5 17 5" />
        </>
      );
    case "mushroom":
      return (
        <>
          <path d="M5.5 12.5a6.5 6.5 0 0 1 13 0h-13Z" />
          <path d="M9.8 12.5v5.2a2.2 2.2 0 0 0 4.4 0v-5.2" />
        </>
      );
    case "pumpkin":
      return (
        <>
          <ellipse cx="12" cy="13" rx="7" ry="5.5" />
          <path d="M12 7.5v11M9 8.2c-1 2.8-1 6.8 0 9.6M15 8.2c1 2.8 1 6.8 0 9.6M12 7.5V5" />
        </>
      );
    case "root_veg":
      return (
        <>
          <path d="M12 8.5c3.5 0 5.5 2.2 5.5 5 0 3.2-3 5.2-5.5 6.5-2.5-1.3-5.5-3.3-5.5-6.5 0-2.8 2-5 5.5-5Z" />
          <path d="M12 8.5V4.5M10 6.5 12 8.5l2-2" />
        </>
      );
    case "herb_sprig":
      return (
        <>
          <path d="M12 19V6" />
          <path d="M12 12c-2.5 0-4.2-1.5-4.5-3.8 2.2.3 3.8 1.6 4.5 3.8Z" />
          <path d="M12 10c2.5 0 4.2-1.5 4.5-3.8-2.2.3-3.8 1.6-4.5 3.8Z" />
          <path d="M12 16c-2 0-3.5-1.2-3.8-3 1.8.2 3.2 1.2 3.8 3Z" />
        </>
      );
    case "herb_bundle":
      return (
        <>
          <path d="M8 19l4-12 4 12" />
          <path d="M6.5 13h11M12 7V4.5" />
        </>
      );
    case "scallion":
      return (
        <>
          <path d="M8.5 19c1-4 1-9.5-1.5-13.5M12 19V5M15.5 19c-1-4-1-9.5 1.5-13.5" />
        </>
      );
    case "bean":
      return (
        <>
          <path d="M8.5 16.5c-2.5-2-2.5-6.5.5-9s7-2 8.5 1c1 2.2-.8 3.5-2.5 4.2-1.8.8-2.2 2-3.5 3.2-1 .9-2 1.2-3 .6Z" />
          <path d="M12.5 10.5h.1" />
        </>
      );
    case "rice_bowl":
      return (
        <>
          <path d="M4.5 12.5h15a7.5 7.5 0 0 1-15 0Z" />
          <path d="M8.5 20h7" />
          <path d="M8.5 9c0-1.3.7-2 .7-3M12 9c0-1.3.7-2 .7-3M15.5 9c0-1.3.7-2 .7-3" />
        </>
      );
    case "bread_oval":
      return (
        <>
          <ellipse cx="12" cy="12" rx="7.5" ry="5" />
          <path d="M8.5 10.5l1.5 3M12 10l1.5 3.5M15.5 10.5l1 2.5" />
        </>
      );
    case "bread_round":
      return (
        <>
          <circle cx="12" cy="12" r="6.8" />
          <path d="M9.5 10h.1M14.5 10h.1M12 12.5h.1M9.5 14.8h.1M14.5 14.8h.1" />
        </>
      );
    case "pasta":
      return (
        <>
          <path d="M6 17.5 18 6.5M8.5 19l10.5-10M5 14l9-8.5" />
        </>
      );
    case "noodle_bowl":
      return (
        <>
          <path d="M5 12.5h14a7 7 0 0 1-14 0Z" />
          <path d="M8.5 9.5c1-1.5 2.5-1.5 3.5 0s2.5 1.5 3.5 0" />
          <path d="M10 6h8" />
        </>
      );
    case "flour_bag":
      return (
        <>
          <path d="M8 7.5h8l1.8 10.5a2 2 0 0 1-2 2H8.2a2 2 0 0 1-2-2L8 7.5Z" />
          <path d="M9 4.5 10.5 7.5h3L15 4.5" />
        </>
      );
    case "grain_wheat":
      return (
        <>
          <path d="M12 19V5" />
          <path d="M12 9c-2-1.2-3.5-1.2-3.5-3 2 0 3.5 1 3.5 3ZM12 9c2-1.2 3.5-1.2 3.5-3-2 0-3.5 1-3.5 3Z" />
          <path d="M12 13.5c-2-1.2-3.5-1.2-3.5-3 2 0 3.5 1 3.5 3ZM12 13.5c2-1.2 3.5-1.2 3.5-3-2 0-3.5 1-3.5 3Z" />
        </>
      );
    case "meat_cut":
      return (
        <>
          <path d="M6.5 14.5c0-4.2 3.5-7.5 8-7.5 2.5 0 4 1.5 4 3.6 0 3.7-3.8 7.4-8.2 7.4-2.3 0-3.8-1.4-3.8-3.5Z" />
          <circle cx="14" cy="11" r="1.3" />
        </>
      );
    case "minced":
      return (
        <>
          <path d="M6 13.5c0-3 2.5-5.5 6-5.5s6 2.5 6 5.5-2.5 4.5-6 4.5-6-1.5-6-4.5Z" />
          <path d="M9.5 11.5c1 .5 2 .5 3 0M11 14c1 .5 2 .5 3 0" />
        </>
      );
    case "chicken_whole":
      return (
        <>
          <path d="M7 13.5c0-3.5 2.8-6 6-6 3.5 0 6 2.5 6 5.5s-2.5 5-6 5c-3.5 0-6-1.5-6-4.5Z" />
          <path d="M7 13.5 5 11.5M14.5 7.5 16 5.5" />
        </>
      );
    case "drumstick":
      return (
        <>
          <path d="M13.5 6.5a4.5 4.5 0 1 1-4.8 7.5l-2.5 2.5a1.5 1.5 0 0 1-2.2-2.2l2.5-2.5a4.5 4.5 0 0 1 7-5.3Z" />
        </>
      );
    case "breast":
      return (
        <>
          <path d="M6.5 14c0-4 3-7 7.5-7 2.5 0 4 1.5 4 3.5 0 4-3.5 7.5-7.5 7.5-2.5 0-4-1.5-4-4Z" />
        </>
      );
    case "fish":
      return (
        <>
          <path d="M5 12c2.5-4 6.5-5.5 10.5-3.5l3.5-2.5v12l-3.5-2.5C11.5 17.5 7.5 16 5 12Z" />
          <circle cx="9.2" cy="11.5" r=".9" />
        </>
      );
    case "shrimp":
      return (
        <>
          <path d="M16 7.5c-4-2-9 .5-9.5 5-.4 3.5 2.2 6 5.8 5.5" />
          <path d="M16 7.5 19 6M12.3 18 14 19.5" />
        </>
      );
    case "egg":
      return (
        <>
          <path d="M12 4.8c3.6 0 6 5 6 8.8a6 6 0 1 1-12 0c0-3.8 2.4-8.8 6-8.8Z" />
        </>
      );
    case "milk_bottle":
      return (
        <>
          <path d="M9 4.5h6v2.5l2 3v9a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-9l2-3V4.5Z" />
          <path d="M7.5 12h9" />
        </>
      );
    case "yogurt_tub":
      return (
        <>
          <path d="M6.5 9h11l-1.2 9.5a1.5 1.5 0 0 1-1.5 1.3H9.2a1.5 1.5 0 0 1-1.5-1.3L6.5 9Z" />
          <path d="M5.5 9h13" />
          <path d="M12 5v4" />
        </>
      );
    case "cheese_wedge":
      return (
        <>
          <path d="M5 17.5V10l12-4.5 2 3v9H5Z" />
          <circle cx="10.5" cy="13.5" r="1.2" />
          <circle cx="15" cy="14.5" r=".9" />
        </>
      );
    case "doogh_bottle":
      return (
        <>
          <path d="M10 4h4v3l2 3.5v8.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-8.5L10 7V4Z" />
          <path d="M8.5 13h7M8.5 15.5h7" />
        </>
      );
    case "butter_block":
      return (
        <>
          <rect x="4.5" y="10" width="15" height="7" rx="1.6" />
          <path d="M8.5 10V7.5h7V10" />
        </>
      );
    case "cream_cup":
      return (
        <>
          <path d="M6.5 11.5h11l-1.2 7H7.7l-1.2-7Z" />
          <path d="M8 11.5c0-2.5 2-4 4-4s4 1.5 4 4" />
        </>
      );
    case "kashk_jar":
      return (
        <>
          <rect x="7" y="7.5" width="10" height="12" rx="2.5" />
          <path d="M8.5 5h7v2.5h-7z" />
          <path d="M9.5 13h5" />
        </>
      );
    case "oil_bottle":
      return (
        <>
          <path d="M9.5 4.5h5v2.5l2.5 3v8.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 18.5V10l2.5-3V4.5Z" />
          <path d="M12 12c1.2 1.4 1.8 2.4 1.8 3.2a1.8 1.8 0 1 1-3.6 0c0-.8.6-1.8 1.8-3.2Z" />
        </>
      );
    case "oil_can":
      return (
        <>
          <rect x="5.5" y="6" width="13" height="13" rx="2" />
          <path d="M5.5 10h13M9.5 6V4h5v2" />
        </>
      );
    case "paste_can":
      return (
        <>
          <rect x="6.5" y="5.5" width="11" height="13" rx="1.8" />
          <path d="M6.5 9.5h11M6.5 15h11" />
        </>
      );
    case "sugar_cube":
      return (
        <>
          <rect x="6" y="10" width="6.5" height="6.5" rx="1" />
          <rect x="11.5" y="7" width="6.5" height="6.5" rx="1" />
        </>
      );
    case "sugar_bag":
      return (
        <>
          <path d="M7.5 8h9l1.5 10.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 18.5L7.5 8Z" />
          <path d="M9.5 5h5v3h-5z" />
          <path d="M10.5 13h.1M13.5 13h.1M12 15.5h.1" />
        </>
      );
    case "tea_cup":
      return (
        <>
          <path d="M5.5 9.5h10v5.5a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4V9.5Z" />
          <path d="M15.5 10.5h2a2 2 0 0 1 0 4h-2" />
          <path d="M8.5 6.5c0-1 .6-1.5.6-2.2M12 6.5c0-1 .6-1.5.6-2.2" />
        </>
      );
    case "honey_jar":
      return (
        <>
          <path d="M8 7h8l1.5 3.5v6.5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-6.5L8 7Z" />
          <path d="M9 4.5h6v2.5H9z" />
          <path d="M9.5 12.5 12 11l2.5 1.5v2.5L12 16.5 9.5 15v-2.5Z" />
        </>
      );
    case "walnut":
      return (
        <>
          <ellipse cx="12" cy="12" rx="6.8" ry="7.8" />
          <path d="M12 4.5v15" />
          <path d="M8.5 9.5c1.2.4 2 .2 2.5-.5M15.5 9.5c-1.2.4-2 .2-2.5-.5M8.5 14.5c1.2-.4 2-.2 2.5.5M15.5 14.5c-1.2-.4-2-.2-2.5.5" />
        </>
      );
    case "almond":
      return (
        <>
          <path d="M12 5c3.5 3 5.5 6.5 5.5 9.5a5.5 5.5 0 0 1-11 0C6.5 11.5 8.5 8 12 5Z" />
          <path d="M12 8.5v8" />
        </>
      );
    case "pistachio":
      return (
        <>
          <path d="M12 5c4 0 6.5 3.3 6.5 7.2 0 3.8-2.6 6.8-6.5 6.8s-6.5-3-6.5-6.8C5.5 8.3 8 5 12 5Z" />
          <path d="M12 5.2c-1.5 2.5-1.5 9.8 0 13.6" />
          <path d="M12 7.5c1.8 1.6 2.3 4.8 1 7.8" />
        </>
      );
    case "raisin":
      return (
        <>
          <circle cx="9.5" cy="10.5" r="2.2" />
          <circle cx="14.5" cy="11.5" r="2.2" />
          <circle cx="11.5" cy="15.5" r="2.2" />
        </>
      );
    case "spice_jar":
      return (
        <>
          <path d="M8.5 7.5h7v10a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-10Z" />
          <path d="M9.5 4.5h5v3h-5z" />
          <path d="M10.5 12h3M10.5 15h3" />
        </>
      );
    case "saffron":
      return (
        <>
          <path d="M12 19V11" />
          <path d="M12 11c-2.5-1.2-4-3.6-4-6.2 2.2.8 3.6 2.7 4 6.2Z" />
          <path d="M12 11c2.5-1.2 4-3.6 4-6.2-2.2.8-3.6 2.7-4 6.2Z" />
          <path d="M12 11V4.5" />
        </>
      );
    case "salt_shaker":
      return (
        <>
          <path d="M8.5 9h7l1 10a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 19l1-10Z" />
          <path d="M9.5 9a2.5 2.5 0 0 1 5 0" />
          <path d="M11 4.5h.1M13 4.5h.1" />
        </>
      );
    case "generic":
    default:
      return (
        <>
          <path d="M4.5 10.5h15l-1.3 8H5.8l-1.3-8Z" />
          <path d="M8.5 10.5 12 5.5l3.5 5" />
        </>
      );
  }
}

export default function InflationItemMark({
  name,
  categoryName,
  emblem,
  size = 34,
}: {
  name?: string | null;
  categoryName?: string | null;
  emblem?: InflationEmblemKind;
  size?: number;
}) {
  const kind = emblem ?? detectInflationEmblem(name, categoryName);
  const spec = MARK_SPECS[kind] ?? MARK_SPECS.generic;
  const iconPx = Math.round(size * (spec.badge ? 0.48 : 0.54));

  return (
    <span
      className="infl-item-mark"
      style={{
        position: "relative",
        width: size,
        height: size,
        backgroundColor: spec.bg,
        color: spec.ink,
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        xmlns="http://www.w3.org/2000/svg"
      >
        {renderGlyph(spec.glyph)}
      </svg>
      {spec.badge && (
        <span
          style={{
            position: "absolute",
            bottom: -2,
            left: -2,
            minWidth: 15,
            height: 14,
            padding: "0 3px",
            borderRadius: 999,
            backgroundColor: spec.ink,
            color: "#ffffff",
            fontSize: 8.5,
            fontWeight: 700,
            lineHeight: "14px",
            textAlign: "center",
            boxShadow: "0 0 0 1.5px var(--surface, #ffffff)",
            letterSpacing: "-0.02em",
          }}
        >
          {spec.badge}
        </span>
      )}
    </span>
  );
}
