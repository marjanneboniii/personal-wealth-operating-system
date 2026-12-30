"use client";

import type { CSSProperties } from "react";

/**
 * Unique, non-repeating Kashi 2.0 SVG logos & harmonious color palette
 * for EVERY expense group, EVERY standard expense subcategory (~135+ codes),
 * and smart automatic keyword-based logo generation for user-created subcategories.
 */

export type ExpenseVisualSpec = {
  key: string;
  color: string;
};

const EXPENSE_BY_CODE: Record<string, ExpenseVisualSpec> = {
  // ── 21 Parent Groups ──
  FOD: { key: "grp_fod", color: "#16a34a" },
  HSG: { key: "grp_hsg", color: "#2563eb" },
  BIL: { key: "grp_bil", color: "#0891b2" },
  KTC: { key: "grp_ktc", color: "#0f766e" },
  ELC: { key: "grp_elc", color: "#ca8a04" },
  DIG: { key: "grp_dig", color: "#4f46e5" },
  TRN: { key: "grp_trn", color: "#0284c7" },
  HYG: { key: "grp_hyg", color: "#0d9488" },
  BTY: { key: "grp_bty", color: "#9333ea" },
  CLT: { key: "grp_clt", color: "#475569" },
  HLT: { key: "grp_hlt", color: "#e11d48" },
  ENT: { key: "grp_ent", color: "#0369a1" },
  COM: { key: "grp_com", color: "#0e7490" },
  FAM: { key: "grp_fam", color: "#65a30d" },
  INS: { key: "grp_ins", color: "#334155" },
  FIN: { key: "grp_fin", color: "#6d28d9" },
  EDU: { key: "grp_edu", color: "#15803d" },
  WRK: { key: "grp_wrk", color: "#1e293b" },
  TAX: { key: "grp_tax", color: "#92400e" },
  SOC: { key: "grp_soc", color: "#db2777" },
  MSC: { key: "grp_msc", color: "#57534e" },

  // ── FOD: خوراک و خواربار ──
  "FOD-GROCERY-HOME": { key: "fod_grocery_home", color: "#16a34a" },
  "FOD-GROCERY-DAILY": { key: "fod_fruit", color: "#22c55e" },
  "FOD-MEAT": { key: "fod_meat", color: "#dc2626" },
  "FOD-DAIRY": { key: "fod_dairy", color: "#0284c7" },
  "FOD-SPICE": { key: "fod_spice", color: "#d97706" },
  "FOD-NUTS": { key: "fod_nuts", color: "#b45309" },
  "FOD-SNACK": { key: "fod_snack", color: "#f97316" },
  "FOD-COFFEE": { key: "fod_cafe", color: "#92400e" },
  "FOD-DELIVERY": { key: "fod_delivery", color: "#ea580c" },
  "FOD-REST": { key: "fod_fastfood", color: "#e11d48" },
  "FOD-OTHER": { key: "fod_other", color: "#4d7c0f" },

  // ── HSG: مسکن ──
  "HSG-RENT": { key: "hsg_rent", color: "#2563eb" },
  "HSG-CHARGE": { key: "hsg_charge", color: "#0284c7" },
  "HSG-MAINT": { key: "hsg_maint", color: "#d97706" },
  "HSG-PLUMB": { key: "hsg_plumb", color: "#0891b2" },
  "HSG-EQUIP": { key: "hsg_equip", color: "#0f766e" },
  "HSG-APPLIANCE": { key: "hsg_appliance", color: "#4f46e5" },
  "HSG-FURNITURE": { key: "hsg_furniture", color: "#b45309" },
  "HSG-DECOR": { key: "hsg_decor", color: "#16a34a" },
  "HSG-CLEAN": { key: "hsg_clean", color: "#0d9488" },
  "HSG-OTHER": { key: "hsg_other", color: "#475569" },

  // ── BIL: قبوض و انرژی ──
  "HSG-ELEC": { key: "bil_elec", color: "#eab308" },
  "HSG-GAS": { key: "bil_gas", color: "#ea580c" },
  "HSG-WATER": { key: "bil_water", color: "#0284c7" },
  "HSG-INT": { key: "bil_int", color: "#4f46e5" },
  "HSG-PHONE": { key: "bil_phone", color: "#0d9488" },

  // ── KTC: لوازم و تجهیزات آشپزخانه ──
  "KTC-COOKWARE": { key: "ktc_cookware", color: "#0f766e" },
  "KTC-TABLEWARE": { key: "ktc_tableware", color: "#0284c7" },
  "KTC-APPLIANCE": { key: "ktc_appliance", color: "#d97706" },
  "KTC-STORAGE": { key: "ktc_storage", color: "#16a34a" },
  "KTC-UTENSIL": { key: "ktc_utensil", color: "#4f46e5" },
  "KTC-REPAIR": { key: "ktc_repair", color: "#dc2626" },
  "KTC-OTHER": { key: "ktc_other", color: "#57534e" },

  // ── ELC: تجهیزات الکتریکی و روشنایی ──
  "ELC-LIGHT": { key: "elc_light", color: "#eab308" },
  "ELC-WIRING": { key: "elc_wiring", color: "#ea580c" },
  "ELC-BATTERY": { key: "elc_battery", color: "#16a34a" },
  "ELC-TOOLS": { key: "elc_tools", color: "#2563eb" },
  "ELC-SERVICE": { key: "elc_service", color: "#0891b2" },
  "ELC-OTHER": { key: "elc_other", color: "#ca8a04" },

  // ── DIG: کالاهای دیجیتال و صوتی‌تصویری ──
  "COM-DEVICE": { key: "dig_phone", color: "#4f46e5" },
  "DIG-LAPTOP": { key: "dig_laptop", color: "#2563eb" },
  "DIG-TV-AUDIO": { key: "dig_tv", color: "#7c3aed" },
  "DIG-ACCESSORY": { key: "dig_accessory", color: "#0891b2" },
  "DIG-SMART": { key: "dig_smart", color: "#0d9488" },
  "DIG-REPAIR": { key: "dig_repair", color: "#dc2626" },
  "DIG-OTHER": { key: "dig_other", color: "#475569" },

  // ── TRN: خودرو و حمل‌ونقل ──
  "TRN-FUEL": { key: "trn_fuel", color: "#ea580c" },
  "TRN-INS-TP": { key: "trn_ins_tp", color: "#2563eb" },
  "TRN-INS-BODY": { key: "trn_ins_body", color: "#4f46e5" },
  "TRN-OIL": { key: "trn_oil", color: "#b45309" },
  "TRN-REPAIR": { key: "trn_repair", color: "#dc2626" },
  "TRN-TIRE": { key: "trn_tire", color: "#334155" },
  "TRN-DETAILING": { key: "trn_detailing", color: "#7c3aed" },
  "TRN-WASH": { key: "trn_wash", color: "#0891b2" },
  "TRN-PARK": { key: "trn_park", color: "#0284c7" },
  "TRN-TOLL": { key: "trn_toll", color: "#d97706" },
  "TRN-INSPECT": { key: "trn_inspect", color: "#16a34a" },
  "TRN-TAXI": { key: "trn_taxi", color: "#eab308" },
  "TRN-PUBLIC": { key: "trn_public", color: "#0d9488" },
  "TRN-INTERCITY": { key: "trn_intercity", color: "#0369a1" },
  "TRN-DEPR": { key: "trn_depr", color: "#64748b" },
  "TRN-OTHER": { key: "trn_other", color: "#475569" },

  // ── HYG: بهداشت شخصی و شوینده‌ها ──
  "HYG-SHAMPOO": { key: "hyg_shampoo", color: "#0d9488" },
  "HYG-COSM-MEN": { key: "hyg_men", color: "#2563eb" },
  "HYG-COSM-WOMEN": { key: "hyg_women", color: "#db2777" },
  "HYG-PERFUME": { key: "hyg_perfume", color: "#9333ea" },
  "HYG-DENTAL": { key: "hyg_dental", color: "#0284c7" },
  "HYG-PAPER": { key: "hyg_paper", color: "#0891b2" },
  "HYG-OTHER": { key: "hyg_other", color: "#14b8a6" },

  // ── BTY: آرایش و زیبایی ──
  "HYG-HAIR": { key: "bty_hair_men", color: "#2563eb" },
  "BTY-HAIR-WOMEN": { key: "bty_hair_women", color: "#db2777" },
  "BTY-BARBER-BEARD": { key: "bty_beard", color: "#334155" },
  "BTY-KERATIN": { key: "bty_keratin", color: "#9333ea" },
  "BTY-COLOR": { key: "bty_color", color: "#e11d48" },
  "BTY-MAKEUP": { key: "bty_makeup", color: "#c026d3" },
  "HYG-EYEBROW": { key: "bty_eyebrow", color: "#7c3aed" },
  "HYG-NAIL": { key: "bty_nail", color: "#ec4899" },
  "HYG-PEDICURE": { key: "bty_pedicure", color: "#0d9488" },
  "HYG-LASER-FACE": { key: "bty_laser_face", color: "#0891b2" },
  "HYG-LASER-BODY": { key: "bty_laser_body", color: "#0284c7" },
  "BTY-SKIN": { key: "bty_skin", color: "#16a34a" },
  "BTY-MASSAGE": { key: "bty_massage", color: "#0f766e" },
  "BTY-OTHER": { key: "bty_other", color: "#a855f7" },

  // ── CLT: پوشاک و اکسسوری ──
  "CLT-PERSONAL": { key: "clt_personal", color: "#475569" },
  "CLT-SPOUSE": { key: "clt_spouse", color: "#db2777" },
  "CLT-KIDS": { key: "clt_kids", color: "#f97316" },
  "CLT-SPORT": { key: "clt_sport", color: "#16a34a" },
  "CLT-UNDERWEAR": { key: "clt_underwear", color: "#0891b2" },
  "CLT-SHOES": { key: "clt_shoes", color: "#b45309" },
  "CLT-BAG": { key: "clt_bag", color: "#7c3aed" },
  "CLT-WATCH": { key: "clt_watch", color: "#ca8a04" },
  "CLT-LAUNDRY": { key: "clt_laundry", color: "#0284c7" },
  "CLT-OTHER": { key: "clt_other", color: "#64748b" },

  // ── HLT: سلامت و درمان ──
  "HLT-DOCTOR": { key: "hlt_doctor", color: "#e11d48" },
  "HLT-PHARM": { key: "hlt_pharm", color: "#16a34a" },
  "HLT-LAB": { key: "hlt_lab", color: "#0891b2" },
  "HLT-DENTAL": { key: "hlt_dental", color: "#0284c7" },
  "HLT-EYE": { key: "hlt_eye", color: "#4f46e5" },
  "HLT-SERVICES": { key: "hlt_services", color: "#dc2626" },
  "HLT-HOSPITAL": { key: "hlt_hospital", color: "#be123c" },
  "HLT-PSY": { key: "hlt_psy", color: "#7c3aed" },
  "HLT-CHECKUP": { key: "hlt_checkup", color: "#0d9488" },
  "HLT-OPTICS": { key: "hlt_optics", color: "#2563eb" },
  "HLT-SUPPLEMENT": { key: "hlt_supplement", color: "#d97706" },
  "HLT-OTHER": { key: "hlt_other", color: "#f43f5e" },

  // ── ENT: تفریح، سفر و گردش ──
  "ENT-DINING": { key: "ent_dining", color: "#ea580c" },
  "ENT-TRIP-SHORT": { key: "ent_trip_short", color: "#0284c7" },
  "ENT-TRAVEL": { key: "ent_travel", color: "#2563eb" },
  "ENT-HOTEL": { key: "ent_hotel", color: "#0f766e" },
  "ENT-NATURE": { key: "ent_nature", color: "#16a34a" },
  "ENT-CINEMA": { key: "ent_cinema", color: "#9333ea" },
  "ENT-SPORT": { key: "ent_sport", color: "#e11d48" },
  "ENT-ACTIVITY": { key: "ent_activity", color: "#d97706" },
  "ENT-FUN": { key: "ent_fun", color: "#ec4899" },
  "ENT-OTHER": { key: "ent_other", color: "#0369a1" },

  // ── COM: ارتباطات و اشتراک‌های دیجیتال ──
  "COM-MOBILE": { key: "com_mobile", color: "#0284c7" },
  "COM-INTERNET": { key: "com_internet", color: "#4f46e5" },
  "COM-SUB": { key: "com_sub", color: "#9333ea" },
  "COM-SOFTWARE": { key: "com_software", color: "#2563eb" },
  "COM-CLOUD": { key: "com_cloud", color: "#0891b2" },
  "COM-NEWS": { key: "com_news", color: "#b45309" },
  "COM-AI": { key: "com_ai", color: "#0d9488" },
  "COM-OTHER": { key: "com_other", color: "#0e7490" },

  // ── FAM: خانواده، خانه و حیوانات خانگی ──
  "FAM-SPOUSE-ALLOWANCE": { key: "fam_spouse", color: "#db2777" },
  "FAM-CHILD": { key: "fam_child", color: "#0284c7" },
  "FAM-TOYS": { key: "fam_toys", color: "#f97316" },
  "FAM-ELDER": { key: "fam_elder", color: "#0f766e" },
  "SOC-FAMILY-HELP": { key: "fam_help", color: "#16a34a" },
  "FAM-HOST": { key: "fam_host", color: "#d97706" },
  "FAM-EVENTS": { key: "fam_events", color: "#9333ea" },
  "FAM-PET": { key: "fam_pet", color: "#b45309" },
  "FAM-OTHER": { key: "fam_other", color: "#65a30d" },

  // ── INS: بیمه‌ها ──
  "INS-SOCIAL": { key: "ins_social", color: "#2563eb" },
  "INS-HEALTH": { key: "ins_health", color: "#e11d48" },
  "INS-LIFE": { key: "ins_life", color: "#0d9488" },
  "INS-HOME": { key: "ins_home", color: "#d97706" },
  "INS-OTHER": { key: "ins_other", color: "#334155" },

  // ── FIN: هزینه‌های مالی و بانکی ──
  "INS-BANK-FEE": { key: "fin_bank", color: "#6d28d9" },
  "INS-FIN-FEE": { key: "fin_fee", color: "#4f46e5" },
  "INS-OTHER-FIN": { key: "fin_other", color: "#7c3aed" },

  // ── EDU: آموزش و رشد فردی ──
  "EDU-TUITION": { key: "edu_tuition", color: "#15803d" },
  "EDU-COURSE": { key: "edu_course", color: "#0284c7" },
  "EDU-LANG": { key: "edu_lang", color: "#7c3aed" },
  "EDU-BOOK": { key: "edu_book", color: "#b45309" },
  "EDU-EXAM": { key: "edu_exam", color: "#dc2626" },
  "EDU-TOOLS": { key: "edu_tools", color: "#0f766e" },
  "EDU-OTHER": { key: "edu_other", color: "#16a34a" },

  // ── WRK: هزینه‌های شغلی ──
  "WRK-TOOLS": { key: "wrk_tools", color: "#1e293b" },
  "WRK-SOFTWARE": { key: "wrk_software", color: "#4f46e5" },
  "WRK-SERVICES": { key: "wrk_services", color: "#0891b2" },
  "WRK-ADS": { key: "wrk_ads", color: "#ea580c" },
  "WRK-COWORK": { key: "wrk_cowork", color: "#0f766e" },
  "WRK-COMMUTE": { key: "wrk_commute", color: "#0284c7" },
  "WRK-OTHER": { key: "wrk_other", color: "#475569" },

  // ── TAX: مالیات و امور اداری ──
  "TAX-TAX": { key: "tax_tax", color: "#92400e" },
  "TAX-MUNICIPAL": { key: "tax_municipal", color: "#0891b2" },
  "TAX-DOCS": { key: "tax_docs", color: "#2563eb" },
  "TAX-LEGAL": { key: "tax_legal", color: "#6d28d9" },
  "TAX-ADMIN": { key: "tax_admin", color: "#b45309" },
  "TAX-OTHER": { key: "tax_other", color: "#57534e" },

  // ── SOC: هدایا و امور اجتماعی ──
  "SOC-GIFT": { key: "soc_gift", color: "#db2777" },
  "SOC-CHARITY": { key: "soc_charity", color: "#16a34a" },
  "SOC-RELIGIOUS": { key: "soc_religious", color: "#0f766e" },
  "SOC-SOCIAL": { key: "soc_social", color: "#9333ea" },
  "SOC-OTHER": { key: "soc_other", color: "#e11d48" },

  // ── MSC: متفرقه ──
  "MSC-MISC": { key: "msc_misc", color: "#57534e" },
  "MSC-EMERGENCY": { key: "msc_emergency", color: "#dc2626" },
};

/** Keyword-based visual resolver for custom/user-created subcategories & fallback names. */
const KEYWORD_VISUALS: Array<{ re: RegExp; spec: ExpenseVisualSpec }> = [
  // ── FOD custom & detailed items ──
  { re: /بستنی|فالوده|آیس|ice\s?cream/, spec: { key: "fod_icecream", color: "#ec4899" } },
  { re: /آش(?:$|\s|[‌\-_])|آش‌|آش رشته|آش شله/, spec: { key: "fod_ash", color: "#15803d" } },
  { re: /حلیم|هلیم|شله/, spec: { key: "fod_haleem", color: "#b45309" } },
  { re: /تخم\s?مرغ|تخم‌مرغ/, spec: { key: "fod_egg", color: "#d97706" } },
  { re: /(?:^|[\s‌\-_«"(])مرغ(?!داری)(?=$|[\s‌\-_»").،,])|جوجه|بال|ران مرغ|مرغ کامل/, spec: { key: "fod_poultry", color: "#ea580c" } },
  { re: /ماهی|میگو|تن ماهی|آبزی/, spec: { key: "fod_fish", color: "#0284c7" } },
  { re: /گوشت|قصاب|استیک|چرخ‌کرده|پروتئین/, spec: { key: "fod_meat", color: "#dc2626" } },
  { re: /نخود|لوبیا|عدس|لپه|حبوبات|ماش/, spec: { key: "fod_legumes", color: "#ca8a04" } },
  { re: /ترشی|خیارشور|زیتون‌پرورده|(?:^|\s)شور(?=$|\s)/, spec: { key: "fod_pickle", color: "#65a30d" } },
  { re: /(?:^|\s)نان(?=$|\s)|نون|غلات|برنج|ماکارونی|پاستا|بربری|سنگک|لواش|نانوایی/, spec: { key: "fod_bread", color: "#d97706" } },
  { re: /شیرینی|دسر|کیک|باقلوا|قنادی|کلوچه|دونات/, spec: { key: "fod_dessert", color: "#db2777" } },
  { re: /نوشیدنی|آبمیوه|نوشابه|دلستر|دوغ|شربت|آب معدنی/, spec: { key: "fod_drink", color: "#0891b2" } },
  { re: /قهوه|چای|دمنوش|نسکافه|اسپرسو|چایخانه/, spec: { key: "fod_tea_coffee", color: "#78350f" } },
  { re: /کافه|کافی‌شاپ|لاته|کاپوچینو/, spec: { key: "fod_cafe", color: "#92400e" } },
  { re: /لبنیات|(?:^|\s)شیر(?=$|\s)|ماست|پنیر|کره|خامه|کشک/, spec: { key: "fod_dairy", color: "#0284c7" } },
  { re: /آجیل|خشکبار|پسته|بادام|گردو|فندق|تخمه|کشمش/, spec: { key: "fod_nuts", color: "#b45309" } },
  { re: /ادویه|چاشنی|روغن|رب|سس|نمک|زردچوبه|زعفران/, spec: { key: "fod_spice", color: "#d97706" } },
  { re: /تنقلات|چیپس|پفک|شکلات|پاستیل|بیسکویت/, spec: { key: "fod_snack", color: "#f97316" } },
  { re: /سفارش آنلاین|اسنپ‌فود|اسنپ فود|پیک غذا|تحویل غذا/, spec: { key: "fod_delivery", color: "#ea580c" } },
  { re: /فست‌فود|فست فود|رستوران|ساندویچ|پیتزا|برگر|کباب|غذای بیرون/, spec: { key: "fod_fastfood", color: "#e11d48" } },
  { re: /میوه|تره‌بار|سبزی|صیفی/, spec: { key: "fod_fruit", color: "#22c55e" } },
  { re: /مواد اولیه|خواربار|سوپرمارکت|بقالی/, spec: { key: "fod_grocery_home", color: "#16a34a" } },

  // ── HSG / KTC / ELC custom & detailed items ──
  { re: /لوازم الکتریکی منزل|جاروبرقی|اتو\b|سشوار|مخلوط‌کن|چای‌ساز|کتری برقی/, spec: { key: "hsg_electric", color: "#ca8a04" } },
  { re: /ابزار و تجهیزات آشپزخانه|تجهیزات آشپزخانه|چاقو|قابلمه|ماهیتابه/, spec: { key: "hsg_equip", color: "#0f766e" } },
  { re: /اجاره|قسط مسکن|رهن|ودیعه|کمیسیون/, spec: { key: "hsg_rent", color: "#2563eb" } },
  { re: /شارژ.*ساختمان|شارژ ماهانه|آسانسور|مشاعات/, spec: { key: "hsg_charge", color: "#0284c7" } },
  { re: /تأسیسات|تاسیسات|لوله‌کشی|لوله کشی|سرمایش|گرمایش|پکیج|شوفاژ/, spec: { key: "hsg_plumb", color: "#0891b2" } },
  { re: /تعمیرات.*منزل|نگهداری منزل|نقاشی|بنایی|نجاری/, spec: { key: "hsg_maint", color: "#d97706" } },
  { re: /یخچال|لباسشویی|ظرفشویی|کولر|لوازم خانگی بزرگ|اجاق/, spec: { key: "hsg_appliance", color: "#4f46e5" } },
  { re: /مبلمان|مبل|فرش|قالی|کالای خواب|تخت|تشک|بالش/, spec: { key: "hsg_furniture", color: "#b45309" } },
  { re: /دکوراسیون|پرده|تابلو|گلدان|خرده‌ریز|شمع/, spec: { key: "hsg_decor", color: "#16a34a" } },
  { re: /نظافت|خدمات منزل|قالیشویی|سمپاشی|اسباب‌کشی/, spec: { key: "hsg_clean", color: "#0d9488" } },

  // ── BIL ──
  { re: /قبض برق|برق\b/, spec: { key: "bil_elec", color: "#eab308" } },
  { re: /قبض گاز|گاز\b/, spec: { key: "bil_gas", color: "#ea580c" } },
  { re: /قبض آب|آب\b|فاضلاب|پسماند/, spec: { key: "bil_water", color: "#0284c7" } },
  { re: /اینترنت ثابت|مودم|فیبر|adsl/, spec: { key: "bil_int", color: "#4f46e5" } },
  { re: /تلفن ثابت|قبض تلفن/, spec: { key: "bil_phone", color: "#0d9488" } },

  // ── ELC & DIG ──
  { re: /چراغ|لامپ|لوستر|نور مخفی|ریسه/, spec: { key: "elc_light", color: "#eab308" } },
  { re: /سه‌راهی|سه راهی|پریز|کلید|سیم|کابل برق/, spec: { key: "elc_wiring", color: "#ea580c" } },
  { re: /باتری|پاوربانک|یوپی‌اس/, spec: { key: "elc_battery", color: "#16a34a" } },
  { re: /گوشی|موبایل|آیفون|سامسونگ|شیائومی/, spec: { key: "dig_phone", color: "#4f46e5" } },
  { re: /لپ‌تاپ|لپ تاپ|کامپیوتر|مانیتور|کیبورد|ماوس|هارد/, spec: { key: "dig_laptop", color: "#2563eb" } },
  { re: /تلویزیون|اسپیکر|هدفون|ایرپاد|صوتی/, spec: { key: "dig_tv", color: "#7c3aed" } },
  { re: /ساعت هوشمند|گجت|اسمارت/, spec: { key: "dig_smart", color: "#0d9488" } },
  { re: /قاب|گلس|شارژر|کابل تایپ/, spec: { key: "dig_accessory", color: "#0891b2" } },

  // ── TRN ──
  { re: /بنزین|سوخت|گازوئیل|cng/, spec: { key: "trn_fuel", color: "#ea580c" } },
  { re: /کارواش|شستشوی خودرو/, spec: { key: "trn_wash", color: "#0891b2" } },
  { re: /پارکینگ|کارت پارک/, spec: { key: "trn_park", color: "#0284c7" } },
  { re: /عوارض آزادراه|طرح ترافیک|جریمه/, spec: { key: "trn_toll", color: "#d97706" } },
  { re: /لاستیک|تایر|پنچر/, spec: { key: "trn_tire", color: "#334155" } },
  { re: /روغن موتور|فیلتر|سرویس دوره‌ای/, spec: { key: "trn_oil", color: "#b45309" } },
  { re: /تاکسی|اسنپ|تپسی|پیک/, spec: { key: "trn_taxi", color: "#eab308" } },
  { re: /مترو|اتوبوس|بی‌آرتی|حمل‌ونقل عمومی/, spec: { key: "trn_public", color: "#0d9488" } },
  { re: /قطار|هواپیما|پرواز|اتوبوس بین‌شهری|بلیط/, spec: { key: "trn_intercity", color: "#0369a1" } },
  { re: /معاینه فنی/, spec: { key: "trn_inspect", color: "#16a34a" } },

  // ── HYG & BTY ──
  { re: /عطر|ادکلن|پرفیوم/, spec: { key: "hyg_perfume", color: "#9333ea" } },
  { re: /مسواک|خمیردندان|دندان|نخ دندان/, spec: { key: "hyg_dental", color: "#0284c7" } },
  { re: /شامپو|صابون|مایع دستشویی|شوینده/, spec: { key: "hyg_shampoo", color: "#0d9488" } },
  { re: /دستمال|پوشک|پد/, spec: { key: "hyg_paper", color: "#0891b2" } },
  { re: /ناخن|مانیکور/, spec: { key: "bty_nail", color: "#ec4899" } },
  { re: /پدیکور|پا/, spec: { key: "bty_pedicure", color: "#0d9488" } },
  { re: /ابرو|مژه|اکستنشن/, spec: { key: "bty_eyebrow", color: "#7c3aed" } },
  { re: /ماساژ/, spec: { key: "bty_massage", color: "#0f766e" } },
  { re: /لیزر/, spec: { key: "bty_laser_face", color: "#0891b2" } },
  { re: /پوست|فیشیال|کرم|ضدآفتاب/, spec: { key: "bty_skin", color: "#16a34a" } },
  { re: /آرایش|میکاپ|رژ|تاتو/, spec: { key: "bty_makeup", color: "#c026d3" } },
  { re: /ریش|اصلاح|آرایشگاه مردانه/, spec: { key: "bty_beard", color: "#334155" } },
  { re: /مو\b|کوتاهی|کراتین|رنگ مو/, spec: { key: "bty_hair_women", color: "#db2777" } },

  // ── CLT ──
  { re: /کفش|کتانی|بوت|دمپایی/, spec: { key: "clt_shoes", color: "#b45309" } },
  { re: /کیف|کوله|چمدان/, spec: { key: "clt_bag", color: "#7c3aed" } },
  { re: /ساعت مچی|عینک آفتابی|زیورآلات/, spec: { key: "clt_watch", color: "#ca8a04" } },
  { re: /خشکشویی|اتوشویی/, spec: { key: "clt_laundry", color: "#0284c7" } },
  { re: /ورزشی|باشگاه|کتونی/, spec: { key: "clt_sport", color: "#16a34a" } },
  { re: /لباس|پوشاک|شلوار|پیراهن|مانتو|شال/, spec: { key: "clt_personal", color: "#475569" } },

  // ── HLT ──
  { re: /دارو|داروخانه|قرص|ویتامین|مکمل/, spec: { key: "hlt_pharm", color: "#16a34a" } },
  { re: /دندانپزشکی|عصب‌کشی|ارتودنسی|ایمپلنت/, spec: { key: "hlt_dental", color: "#0284c7" } },
  { re: /آزمایش|سونوگرافی|رادیولوژی|ام‌آرآی/, spec: { key: "hlt_lab", color: "#0891b2" } },
  { re: /چشم|عینک طبی|لنز|بینایی/, spec: { key: "hlt_eye", color: "#4f46e5" } },
  { re: /بیمارستان|بستری|جراحی|عمل/, spec: { key: "hlt_hospital", color: "#be123c" } },
  { re: /روانشناس|روانپزشک|مشاوره/, spec: { key: "hlt_psy", color: "#7c3aed" } },
  { re: /دکتر|پزشک|ویزیت|مطب|کلینیک|واکسن/, spec: { key: "hlt_doctor", color: "#e11d48" } },

  // ── ENT, COM, FAM, EDU, SOC, TAX, WRK, FIN, INS ──
  { re: /سینما|تئاتر|کنسرت|فیلم/, spec: { key: "ent_cinema", color: "#9333ea" } },
  { re: /هتل|اقامت|ویلا|بوم‌گردی/, spec: { key: "ent_hotel", color: "#0f766e" } },
  { re: /طبیعت|کمپ|کوه|جنگل|پارک/, spec: { key: "ent_nature", color: "#16a34a" } },
  { re: /سفر|مسافرت|تور|گردش/, spec: { key: "ent_travel", color: "#2563eb" } },
  { re: /بازی|گیم|شهربازی|موزه/, spec: { key: "ent_fun", color: "#ec4899" } },
  { re: /هوش مصنوعی|chatgpt|gemini|ai|claude/i, spec: { key: "com_ai", color: "#0d9488" } },
  { re: /vpn|فضای ابری|آیکلود|گوگل درایو/, spec: { key: "com_cloud", color: "#0891b2" } },
  { re: /شارژ سیم|بسته اینترنت|همراه اول|ایرانسل|رایتل/, spec: { key: "com_mobile", color: "#0284c7" } },
  { re: /حیوان|پت|گربه|سگ|دامپزشکی/, spec: { key: "fam_pet", color: "#b45309" } },
  { re: /اسباب‌بازی|اسباب بازی/, spec: { key: "fam_toys", color: "#f97316" } },
  { re: /کودک|بچه|فرزند|پرستار/, spec: { key: "fam_child", color: "#0284c7" } },
  { re: /کتاب|مجله|رمان/, spec: { key: "edu_book", color: "#b45309" } },
  { re: /زبان|انگلیسی|آیلتس|تافل/, spec: { key: "edu_lang", color: "#7c3aed" } },
  { re: /کلاس|دوره|کارگاه|آموزش|کنکور|شهریه/, spec: { key: "edu_course", color: "#0284c7" } },
  { re: /هدیه|کادو|تولد|عروسی/, spec: { key: "soc_gift", color: "#db2777" } },
  { re: /خیریه|کمک|صدقه|زکات|نذر/, spec: { key: "soc_charity", color: "#16a34a" } },
  { re: /بیمه/, spec: { key: "ins_health", color: "#2563eb" } },
  { re: /کارمزد|جریمه|مالیات|عوارض|گذرنامه/, spec: { key: "tax_tax", color: "#92400e" } },

  // ── Parent-group fallbacks (when only Persian group name is provided without groupCode) ──
  { re: /خوراک|خواربار/, spec: { key: "grp_fod", color: "#16a34a" } },
  { re: /خودرو|حمل‌ونقل|حمل و نقل|ماشین/, spec: { key: "grp_trn", color: "#0284c7" } },
  { re: /اشتراک|خدمات دیجیتال|ارتباطات/, spec: { key: "grp_com", color: "#0e7490" } },
  { re: /مسکن|ملک|خانه|آپارتمان/, spec: { key: "grp_hsg", color: "#2563eb" } },
  { re: /قبوض|قبض|انرژی/, spec: { key: "grp_bil", color: "#0891b2" } },
  { re: /پوشاک|اکسسوری/, spec: { key: "grp_clt", color: "#475569" } },
  { re: /تفریح|گردش/, spec: { key: "grp_ent", color: "#0369a1" } },
  { re: /آشپزخانه/, spec: { key: "grp_ktc", color: "#0f766e" } },
  { re: /الکتریکی|روشنایی/, spec: { key: "grp_elc", color: "#ca8a04" } },
  { re: /دیجیتال|صوتی/, spec: { key: "grp_dig", color: "#4f46e5" } },
  { re: /بهداشت/, spec: { key: "grp_hyg", color: "#0d9488" } },
  { re: /زیبایی/, spec: { key: "grp_bty", color: "#9333ea" } },
  { re: /سلامت|درمان/, spec: { key: "grp_hlt", color: "#e11d48" } },
  { re: /خانواده/, spec: { key: "grp_fam", color: "#65a30d" } },
  { re: /امور مالی|بانکی/, spec: { key: "grp_fin", color: "#6d28d9" } },
  { re: /آموزش/, spec: { key: "grp_edu", color: "#15803d" } },
  { re: /شغلی|کسب‌وکار|کسب و کار/, spec: { key: "grp_wrk", color: "#1e293b" } },
  { re: /هدایا|اجتماعی/, spec: { key: "grp_soc", color: "#db2777" } },
];

export function resolveExpenseVisual(
  categoryCode?: string | null,
  categoryName?: string | null,
  groupCode?: string | null,
  customColor?: string | null,
): ExpenseVisualSpec {
  const c = (categoryCode ?? "").trim().toUpperCase();
  const gNorm = (groupCode ?? "").trim().toUpperCase();
  // When rendering a parent group tile directly (no subcategory code or code === groupCode),
  // ALWAYS return its dedicated non-duplicated grp_* visual without keyword-regex hijacking.
  if (gNorm && EXPENSE_BY_CODE[gNorm] && (!c || c === gNorm)) {
    return EXPENSE_BY_CODE[gNorm];
  }
  const exactByCode = c ? EXPENSE_BY_CODE[c] : undefined;
  const isGenericOrGroupCode = !exactByCode || exactByCode.key.startsWith("grp_") || c.endsWith("-OTHER");

  const n = (categoryName ?? "").replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase().trim();
  if (n && /(?:^|[\s‌\-_«"(])مرغ(?!داری)(?=$|[\s‌\-_»").،,])|جوجه|ران مرغ|مرغ کامل/.test(n)) {
    return { key: "fod_poultry", color: "#ea580c" };
  }

  if (exactByCode && !isGenericOrGroupCode) {
    return exactByCode;
  }

  if (n) {
    for (const rule of KEYWORD_VISUALS) {
      if (rule.re.test(n)) return rule.spec;
    }
  }

  if (exactByCode) return exactByCode;

  const g = (groupCode ?? "").trim().toUpperCase();
  if (g && EXPENSE_BY_CODE[g]) {
    return customColor ? { key: EXPENSE_BY_CODE[g].key, color: customColor } : EXPENSE_BY_CODE[g];
  }
  return customColor ? { key: "msc_misc", color: customColor } : EXPENSE_BY_CODE["MSC-MISC"];
}

function ExpenseGlyph({ visualKey, size }: { visualKey: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {/* ── Parent Groups ── */}
      {visualKey === "grp_fod" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 10h14l-1.5 8.5h-11L5 10Z" fill="currentColor" fillOpacity="0.13" />
          <path d="M8.5 10 10.5 5.5M15.5 10l-2-4.5M9 13.5v2.5M12 13.5v2.5M15 13.5v2.5" />
        </g>
      )}
      {visualKey === "grp_hsg" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3.8 11 8.2-6.5 8.2 6.5" />
          <path d="M6 9.8v9.4h12V9.8" fill="currentColor" fillOpacity="0.13" />
          <path d="M10.2 19.2v-4.5h3.6v4.5" />
        </g>
      )}
      {visualKey === "grp_bil" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 4h11v16l-1.8-1.1-1.9 1.1-1.8-1.1-1.8 1.1-1.9-1.1L6.5 20V4Z" fill="currentColor" fillOpacity="0.13" />
          <path d="m12.8 8.2-2.1 3.3h2.6l-1.8 3.5" />
        </g>
      )}
      {visualKey === "grp_ktc" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 10.5h12v5.5a3.2 3.2 0 0 1-3.2 3.2H9.2A3.2 3.2 0 0 1 6 16v-5.5Z" fill="currentColor" fillOpacity="0.13" />
          <path d="M3.8 12H6M18 12h2.2M5.2 8.2h13.6M10 8.2V6.8a2 2 0 0 1 4 0v1.4" />
        </g>
      )}
      {visualKey === "grp_elc" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5a5 5 0 0 0-3.2 8.8c.6.5.9 1.2.9 1.9h4.6c0-.7.3-1.4.9-1.9A5 5 0 0 0 12 4.5Z" fill="currentColor" fillOpacity="0.13" />
          <path d="M9.6 17.6h4.8M10.4 20h3.2" />
        </g>
      )}
      {visualKey === "grp_dig" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="5.5" width="15" height="10" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="M3.2 18.5h17.6M9.5 10.5h5" />
        </g>
      )}
      {visualKey === "grp_trn" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.8 13 6.8 7.5h10.4l2 5.5v4.8H4.8V13Z" fill="currentColor" fillOpacity="0.13" />
          <circle cx="8" cy="17.8" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="16" cy="17.8" r="1.5" fill="currentColor" stroke="none" />
          <path d="M6.5 13h11" />
        </g>
      )}
      {visualKey === "grp_hyg" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 4.2h5M12 4.2v2.6" />
          <rect x="7.2" y="8.5" width="9.6" height="11" rx="2.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M10 14h4M12 12v4" />
        </g>
      )}
      {visualKey === "grp_bty" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7.5" cy="17" r="2.3" fill="currentColor" fillOpacity="0.13" />
          <circle cx="16.5" cy="17" r="2.3" fill="currentColor" fillOpacity="0.13" />
          <path d="M9 15 15.8 5.2M15 15 8.2 5.2" />
        </g>
      )}
      {visualKey === "grp_clt" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m8 5.5-3.5 3 2 3 2-1.2V19h7v-8.7l2 1.2 2-3-3.5-3a4 4 0 0 1-8 0Z" fill="currentColor" fillOpacity="0.13" />
        </g>
      )}
      {visualKey === "grp_hlt" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="4.5" width="15" height="15" rx="3.8" fill="currentColor" fillOpacity="0.13" />
          <path d="M12 8.2v7.6M8.2 12h7.6" />
        </g>
      )}
      {visualKey === "grp_ent" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19.5 5 4.5 10.8l4.8 2 2 4.8L19.5 5Z" fill="currentColor" fillOpacity="0.13" />
          <path d="m9.3 12.8 4-3.2" />
        </g>
      )}
      {visualKey === "grp_com" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="4.5" width="9" height="15" rx="2.2" fill="currentColor" fillOpacity="0.13" />
          <path d="M9 16.5h1M16.5 9a4 4 0 0 1 0 6M18.8 6.8a7 7 0 0 1 0 10.4" />
        </g>
      )}
      {visualKey === "grp_fam" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="8.5" r="2.4" fill="currentColor" fillOpacity="0.13" />
          <circle cx="15.8" cy="9.5" r="2" fill="currentColor" fillOpacity="0.13" />
          <path d="M4.5 18.5a4.5 4.5 0 0 1 9 0M14 18.5a3.8 3.8 0 0 1 6.2-2.6" />
        </g>
      )}
      {visualKey === "grp_ins" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2 5.2 7v5.2c0 4.2 2.9 7.3 6.8 8.3 3.9-1 6.8-4.1 6.8-8.3V7L12 4.2Z" fill="currentColor" fillOpacity="0.13" />
          <path d="m9.3 12.2 1.8 1.8 3.8-3.8" />
        </g>
      )}
      {visualKey === "grp_fin" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.13" />
          <path d="m9 15 6-6" />
          <circle cx="9.2" cy="9.2" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="14.8" r="1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "grp_edu" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3.5 9.8 8.5-3.8 8.5 3.8-8.5 3.8-8.5-3.8Z" fill="currentColor" fillOpacity="0.13" />
          <path d="M7 11.5v4c0 1.4 2.2 2.4 5 2.4s5-1 5-2.4v-4M19.5 10.5v4.5" />
        </g>
      )}
      {visualKey === "grp_wrk" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="8" width="15" height="11" rx="2.2" fill="currentColor" fillOpacity="0.13" />
          <path d="M9.2 8V6.2a1.6 1.6 0 0 1 1.6-1.6h2.4a1.6 1.6 0 0 1 1.6 1.6V8M4.5 12.8h15" />
        </g>
      )}
      {visualKey === "grp_tax" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="4.5" width="13" height="15" rx="2.2" fill="currentColor" fillOpacity="0.13" />
          <path d="M8.8 9h6.4M8.8 12.2h6.4M8.8 15.4h4" />
        </g>
      )}
      {visualKey === "grp_soc" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="10.2" width="14" height="9.2" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="M4 10.2h16V7.4H4v2.8ZM12 7.4v12" />
          <path d="M12 7.4c-1.8 0-3-1-3-2.1a1.3 1.3 0 0 1 2.4-.6L12 7.4Zm0 0c1.8 0 3-1 3-2.1a1.3 1.3 0 0 0-2.4-.6L12 7.4Z" />
        </g>
      )}
      {visualKey === "grp_msc" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.8" y="4.8" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.13" />
          <rect x="13.2" y="4.8" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.13" />
          <rect x="4.8" y="13.2" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.13" />
          <circle cx="16.2" cy="16.2" r="3" fill="currentColor" fillOpacity="0.13" />
        </g>
      )}

      {/* ── FOD: خوراک و خواربار ── */}
      {visualKey === "fod_grocery_home" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.2 9.5h11.6l-1.2 9.5H7.4L6.2 9.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 9.5V7a3 3 0 0 1 6 0v2.5M9.5 13.5h5" />
        </g>
      )}
      {visualKey === "fod_fruit" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 8.2c-2.8-1-5.8.8-5.8 4.4 0 3.7 2.5 6.8 4.6 6.8.8 0 1.2-.4 1.2-.4s.4.4 1.2.4c2.1 0 4.6-3.1 4.6-6.8 0-3.6-3-5.4-5.8-4.4Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M12 8.2c0-2 1.2-3.5 3-4-1.5 0-2.8 1-3 2.5" />
        </g>
      )}
      {visualKey === "fod_meat" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 13c0-3.5 3.1-6.2 7-6.2 3 0 5.5 1.4 6.8 3.5 1.3 2 .6 5-1.7 6.2-2.2 1.2-5 1-7.8 0C6.6 15.6 5 14.6 5 13Z" fill="currentColor" fillOpacity="0.14" />
          <circle cx="10.2" cy="11.8" r="1.7" fill="currentColor" fillOpacity="0.25" />
        </g>
      )}
      {visualKey === "fod_poultry" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13.8 6.2c-1.5.2-2.2 2-2.8 3.6-1.8-.3-3.8-2.2-5.5-3-.8 1.4-.6 3.1.8 4.3-1 .3-1.6 1.2-1.2 2.2.8 2 3.2 3.2 6.8 3.2 3.5 0 6-1.8 6-5.2 0-1.4-.4-2.5-.2-3.8-.3-1.2-1.8-1.6-3.9-1.3Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M13.5 5.8c0-1.1 1-1.7 1.8-.9.5-.9 1.7-.7 1.9.4.7-.3 1.3.4 1 1.1" />
          <path d="M17.8 7.6l2.3.8-2.1.9" />
          <circle cx="16.2" cy="7.5" r="0.8" fill="currentColor" stroke="none" />
          <path d="M9.4 12.2c1.8-.9 3.6-.4 4.3 1.1-1.1 1.2-3.1 1.3-4.3-1.1Z" />
          <path d="M10.4 16.5v3.2M9.1 19.7h2.6M13.9 16.5v3.2M12.6 19.7h2.6" />
        </g>
      )}
      {visualKey === "fod_fish" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18.5 12c-2.8-3.8-6.8-5-10.5-3.2L4.5 6.5v11l3.5-2.3c3.7 1.8 7.7.6 10.5-3.2Z" fill="currentColor" fillOpacity="0.14" />
          <circle cx="14.8" cy="11.4" r="1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "fod_dairy" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8.5 4.5h5l1.5 3.2V19a1.2 1.2 0 0 1-1.2 1.2H8.2A1.2 1.2 0 0 1 7 19V7.7l1.5-3.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 4.5v-1h5v1M7 12h8" />
        </g>
      )}
      {visualKey === "fod_spice" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 4.2h5v2.3l2 2.4V19a1.2 1.2 0 0 1-1.2 1.2H8.7A1.2 1.2 0 0 1 7.5 19V8.9l2-2.4V4.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M7.5 12.5h9M11 4.2h2" />
        </g>
      )}
      {visualKey === "fod_nuts" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="9.2" cy="13" rx="3.4" ry="5" transform="rotate(-18 9.2 13)" fill="currentColor" fillOpacity="0.14" />
          <ellipse cx="14.8" cy="11.5" rx="3.2" ry="4.8" transform="rotate(20 14.8 11.5)" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "fod_snack" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="4.8" width="12" height="14.4" rx="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M6 8.5h12M9.5 13l2.5-2 2.5 2-2.5 2-2.5-2Z" />
        </g>
      )}
      {visualKey === "fod_cafe" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 10.5h10.5v4.8a5 5 0 0 1-5 5h-.5a5 5 0 0 1-5-5v-4.8Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M15.5 11.8h1.8a2 2 0 0 1 0 4h-1.8M8.5 5.2c0 1.2.9 1.5.9 2.5M12 5.2c0 1.2.9 1.5.9 2.5" />
        </g>
      )}
      {visualKey === "fod_tea_coffee" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 11.5a5.5 5.5 0 1 0 11 0h-11Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M17.5 11.5h1.5a1.8 1.8 0 0 1 0 3.6h-2M9 5.5l1.5 2M13.5 5.5l-1 2M5 19.2h14" />
        </g>
      )}
      {visualKey === "fod_delivery" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 15.2a7.5 7.5 0 0 1 15 0h-15Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 5.2v2.5M4 18.2h16M8.5 11.5c1-1.5 2.2-2.2 3.5-2.2" />
        </g>
      )}
      {visualKey === "fod_fastfood" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 11a7 7 0 0 1 14 0H5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M4.2 14h15.6M5.5 16.8h13a1.5 1.5 0 0 1-1.5 1.8H7a1.5 1.5 0 0 1-1.5-1.8Z" />
        </g>
      )}
      {visualKey === "fod_icecream" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 11a4 4 0 1 1 8 0" fill="currentColor" fillOpacity="0.15" />
          <path d="M7.5 11h9l-4.5 9.2L7.5 11Z" fill="currentColor" fillOpacity="0.1" />
        </g>
      )}
      {visualKey === "fod_bread" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 10.5c0-3 3.1-5.2 7-5.2s7 2.2 7 5.2c0 1.4-.8 2.4-1.5 2.8V18H6.5v-4.7C5.8 12.9 5 11.9 5 10.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m10 9.5 1.5 2M13.5 9.5l1.5 2" />
        </g>
      )}
      {visualKey === "fod_ash" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 11.5h14a6.5 6.5 0 0 1-14 0Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 5.5c0 1.2.8 1.5.8 2.6M12 5c0 1.2.8 1.5.8 2.6M15.5 5.5c0 1.2.8 1.5.8 2.6M7 19.2h10" />
        </g>
      )}
      {visualKey === "fod_haleem" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.8 11h14.4c0 4.2-3.2 7.2-7.2 7.2S4.8 15.2 4.8 11Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m14.5 5.2-2.2 5.8M7.5 19.5h9" />
        </g>
      )}
      {visualKey === "fod_pickle" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="7.5" width="10" height="12" rx="2.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 4.8h7v2.7h-7V4.8Z" fill="currentColor" fillOpacity="0.2" />
          <path d="M10.2 12.5v3M13.8 11.5v4" />
        </g>
      )}
      {visualKey === "fod_legumes" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="14" r="2.6" fill="currentColor" fillOpacity="0.16" />
          <circle cx="15" cy="14" r="2.6" fill="currentColor" fillOpacity="0.16" />
          <circle cx="12" cy="8.8" r="2.6" fill="currentColor" fillOpacity="0.16" />
        </g>
      )}
      {visualKey === "fod_egg" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5c-3 0-5.5 4.5-5.5 8.5a5.5 5.5 0 0 0 11 0c0-4-2.5-8.5-5.5-8.5Z" fill="currentColor" fillOpacity="0.14" />
          <circle cx="12" cy="13.5" r="2" fill="currentColor" fillOpacity="0.22" />
        </g>
      )}
      {visualKey === "fod_drink" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 8.5h9l-1.2 10.5H8.7L7.5 8.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M13 8.5 15.2 4h2.3M8.2 12.5h7.6" />
        </g>
      )}
      {visualKey === "fod_dessert" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 13h14v5.5H5V13Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M5 13c0-3 3.1-5.2 7-5.2s7 2.2 7 5.2M12 5.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z" />
        </g>
      )}
      {visualKey === "fod_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 4.5v15M10 4.5v4.2a2.5 2.5 0 0 1-5 0V4.5M16.5 4.5v15M16.5 4.5c2 0 2.8 2 2.8 4.5s-.8 4-2.8 4" />
        </g>
      )}

      {/* ── HSG: مسکن ── */}
      {visualKey === "hsg_rent" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="8.2" cy="12" r="3.4" fill="currentColor" fillOpacity="0.15" />
          <path d="M11.6 12h8.2M16 12v3M19 12v2.2" />
        </g>
      )}
      {visualKey === "hsg_charge" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="4.2" width="12" height="15.6" rx="1.8" fill="currentColor" fillOpacity="0.13" />
          <path d="M9.5 8h1.8M12.7 8h1.8M9.5 11.5h1.8M12.7 11.5h1.8M10.5 19.8v-4h3v4" />
        </g>
      )}
      {visualKey === "hsg_maint" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l2.2-2.2a4.5 4.5 0 0 1-6.2 5.8l-6.4 6.4a1.5 1.5 0 0 1-2.1-2.1l6.4-6.4a4.5 4.5 0 0 1 5.8-6.2l-2.7 1.7Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "hsg_plumb" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.8c-2.6 3.5-5 6.4-5 9.2a5 5 0 0 0 10 0c0-2.8-2.4-5.7-5-9.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M10.2 14.5a2 2 0 0 0 2 2" />
        </g>
      )}
      {visualKey === "hsg_equip" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="5.5" width="13" height="13" rx="2.4" fill="currentColor" fillOpacity="0.13" />
          <path d="M9.5 9.5v5M14.5 9.5v5M12 9.5v5" />
        </g>
      )}
      {visualKey === "hsg_appliance" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="4.2" width="13" height="15.6" rx="2.2" fill="currentColor" fillOpacity="0.13" />
          <path d="M5.5 8.5h13" />
          <circle cx="12" cy="14" r="3.2" fill="currentColor" fillOpacity="0.18" />
        </g>
      )}
      {visualKey === "hsg_furniture" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 11.5V8a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M4 11.5a1.8 1.8 0 0 1 1.8 1.8V16h12.4v-2.7a1.8 1.8 0 1 1 3.6 0V17a1.5 1.5 0 0 1-1.5 1.5H3.7A1.5 1.5 0 0 1 2.2 17v-3.7A1.8 1.8 0 0 1 4 11.5Z" fill="currentColor" fillOpacity="0.16" />
        </g>
      )}
      {visualKey === "hsg_decor" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8.5 14h7l-1 5.5h-5L8.5 14Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 14V8.5M12 10.5c-2.8 0-4.2-1.5-4.2-4 2.5 0 4.2 1.5 4.2 4ZM12 9c2.8 0 4.2-1.5 4.2-4-2.5 0-4.2 1.5-4.2 4Z" />
        </g>
      )}
      {visualKey === "hsg_clean" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 4 1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6L12 4Z" fill="currentColor" fillOpacity="0.15" />
          <path d="m17.5 15.5.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" />
        </g>
      )}
      {visualKey === "hsg_electric" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 4.5v4M15 4.5v4M7.5 8.5h9v3.8a4.5 4.5 0 0 1-9 0V8.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 16.8v3" />
        </g>
      )}
      {visualKey === "hsg_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m4.2 11 7.8-6.2 7.8 6.2" />
          <path d="M6.4 9.8v9.2h11.2V9.8" fill="currentColor" fillOpacity="0.13" />
          <circle cx="12" cy="14.5" r="1.5" />
        </g>
      )}

      {/* ── BIL: قبوض و انرژی ── */}
      {visualKey === "bil_elec" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13.2 4.2 6.8 13h5l-1 6.8 6.4-8.8h-5l1-6.8Z" fill="currentColor" fillOpacity="0.16" />
        </g>
      )}
      {visualKey === "bil_gas" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2c2.8 3.2 5.2 6 5.2 9.4a5.2 5.2 0 0 1-10.4 0c0-2.5 1.4-4.6 3-6.4.4 1.2 1.2 1.8 2 1.8-.3-1.8.2-3.4.2-4.8Z" fill="currentColor" fillOpacity="0.15" />
        </g>
      )}
      {visualKey === "bil_water" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5c-3.2 4-5.5 6.8-5.5 9.8a5.5 5.5 0 0 0 11 0c0-3-2.3-5.8-5.5-9.8Z" fill="currentColor" fillOpacity="0.15" />
        </g>
      )}
      {visualKey === "bil_int" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 9.5a11 11 0 0 1 15 0M7.5 12.8a6.8 6.8 0 0 1 9 0M10.4 16a2.5 2.5 0 0 1 3.2 0" />
          <circle cx="12" cy="18.5" r="1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "bil_phone" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.8 5.2h3.2l1.4 3.5-2 1.5a11 11 0 0 0 4.4 4.4l1.5-2 3.5 1.4v3.2a1.8 1.8 0 0 1-2 1.8C10.2 18.6 5.4 13.8 5 7.2a1.8 1.8 0 0 1 1.8-2Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}

      {/* ── KTC: آشپزخانه ── */}
      {visualKey === "ktc_cookware" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 10.5h13v5.2a3.2 3.2 0 0 1-3.2 3.2H8.7a3.2 3.2 0 0 1-3.2-3.2v-5.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M4 11.5h1.5M18.5 11.5H20M9.5 7.5h5" />
        </g>
      )}
      {visualKey === "ktc_tableware" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.2" fill="currentColor" fillOpacity="0.12" />
          <circle cx="12" cy="12" r="3.6" />
        </g>
      )}
      {visualKey === "ktc_appliance" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 6h9l-1 11.5h-7L7.5 6Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M6.5 17.5h11v2.2h-11v-2.2ZM9.5 6V4.2h5V6" />
        </g>
      )}
      {visualKey === "ktc_storage" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="7.5" width="12" height="11.5" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M5 7.5h14V5.2H5v2.3ZM9.5 12h5" />
        </g>
      )}
      {visualKey === "ktc_utensil" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 4.5v15M5.5 4.5v4.5a2.5 2.5 0 0 0 5 0V4.5M16 4.5v15M16 4.5c2 0 2.8 2 2.8 4.5s-.8 3.5-2.8 3.5" />
        </g>
      )}
      {visualKey === "ktc_repair" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="6.5" fill="currentColor" fillOpacity="0.13" />
          <path d="m9.5 9.5 5 5M14.5 9.5l-5 5" />
        </g>
      )}
      {visualKey === "ktc_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="5.5" width="13" height="13" rx="2.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M9 12h6" />
        </g>
      )}

      {/* ── ELC: الکتریکی و روشنایی ── */}
      {visualKey === "elc_light" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5a4.8 4.8 0 0 0-3 8.5c.6.5.9 1.1.9 1.8h4.2c0-.7.3-1.3.9-1.8a4.8 4.8 0 0 0-3-8.5Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M9.8 17.5h4.4M10.5 19.8h3" />
        </g>
      )}
      {visualKey === "elc_wiring" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="9" width="15" height="6" rx="2.5" fill="currentColor" fillOpacity="0.14" />
          <circle cx="8.5" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="12" r="1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "elc_battery" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="7.5" width="12.5" height="9" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M17.5 10.2h2v3.6h-2M11 10l-1.5 2h3L11 14" />
        </g>
      )}
      {visualKey === "elc_tools" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5v7M9 8.5h6M10.5 11.5h3v7.5h-3v-7.5Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "elc_service" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.2" fill="currentColor" fillOpacity="0.13" />
          <path d="m12.8 8.2-2.1 3.5h2.6l-1.8 3.8" />
        </g>
      )}
      {visualKey === "elc_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 5v4M15 5v4M7.5 9h9v3.5a4.5 4.5 0 0 1-9 0V9Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 17v2.5" />
        </g>
      )}

      {/* ── DIG: دیجیتال ── */}
      {visualKey === "dig_phone" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="3.8" width="10" height="16.4" rx="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M10.5 17.2h3" />
        </g>
      )}
      {visualKey === "dig_laptop" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="5.5" width="15" height="10" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M2.8 18.2h18.4" />
        </g>
      )}
      {visualKey === "dig_tv" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6" width="16" height="11" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 19.5h7M12 17v2.5" />
        </g>
      )}
      {visualKey === "dig_accessory" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 13a6.5 6.5 0 0 1 13 0" />
          <rect x="4.5" y="13" width="3.5" height="5.5" rx="1.2" fill="currentColor" fillOpacity="0.16" />
          <rect x="16" y="13" width="3.5" height="5.5" rx="1.2" fill="currentColor" fillOpacity="0.16" />
        </g>
      )}
      {visualKey === "dig_smart" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7.5" y="7" width="9" height="10" rx="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 7V4.5h5V7M9.5 17v2.5h5V17" />
        </g>
      )}
      {visualKey === "dig_repair" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="5" width="14" height="14" rx="2.5" fill="currentColor" fillOpacity="0.13" />
          <path d="m9.5 9.5 5 5M14.5 9.5l-5 5" />
        </g>
      )}
      {visualKey === "dig_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="M9 2.8v3.2M15 2.8v3.2M9 18v3.2M15 18v3.2" />
        </g>
      )}

      {/* ── TRN: خودرو و حمل‌ونقل ── */}
      {visualKey === "trn_fuel" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 19.5V6.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v13H5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M15 10h2.2a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 0 1.5 1.5M7.5 8h5" />
        </g>
      )}
      {visualKey === "trn_ins_tp" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2 5.5 7v5c0 4 2.8 7 6.5 8 3.7-1 6.5-4 6.5-8V7L12 4.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 12h5" />
        </g>
      )}
      {visualKey === "trn_ins_body" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2 5.5 7v5c0 4 2.8 7 6.5 8 3.7-1 6.5-4 6.5-8V7L12 4.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m9.5 12.2 1.8 1.8 3.5-3.5" />
        </g>
      )}
      {visualKey === "trn_oil" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.8c-2.8 3.6-5 6.3-5 9.2a5 5 0 0 0 10 0c0-2.9-2.2-5.6-5-9.2Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M9.8 14.5h4.4" />
        </g>
      )}
      {visualKey === "trn_repair" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l2.2-2.2a4.5 4.5 0 0 1-6.2 5.8l-6.4 6.4a1.5 1.5 0 0 1-2.1-2.1l6.4-6.4a4.5 4.5 0 0 1 5.8-6.2l-2.7 1.7Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "trn_tire" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.13" />
          <circle cx="12" cy="12" r="2.8" />
          <path d="M12 4.5v4.7M12 14.8v4.7M4.5 12h4.7M14.8 12h4.7" />
        </g>
      )}
      {visualKey === "trn_detailing" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 4 1.8 4.4L18 10l-4.2 1.8L12 16l-1.8-4.2L6 10l4.2-1.8L12 4Z" fill="currentColor" fillOpacity="0.15" />
        </g>
      )}
      {visualKey === "trn_wash" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 14 7 9h10l2 5v4H5v-4Z" fill="currentColor" fillOpacity="0.13" />
          <path d="M8.5 5v1.5M12 4.5V6M15.5 5v1.5" />
        </g>
      )}
      {visualKey === "trn_park" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="4.5" width="15" height="15" rx="3" fill="currentColor" fillOpacity="0.13" />
          <path d="M9.5 16V8h3.5a2.5 2.5 0 0 1 0 5H9.5" />
        </g>
      )}
      {visualKey === "trn_toll" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 18.5V9.5M4.5 11l14-4.5M8 10l2 3M13 8.5l2 3" />
        </g>
      )}
      {visualKey === "trn_inspect" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="4.5" width="14" height="15" rx="2.5" fill="currentColor" fillOpacity="0.13" />
          <path d="m9 12.2 2 2 4-4" />
        </g>
      )}
      {visualKey === "trn_taxi" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 13.5 6.5 8.2h11l2 5.3v4.5h-15v-4.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 8.2V6h5v2.2M6 13.5h12" />
        </g>
      )}
      {visualKey === "trn_public" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="4.5" width="13" height="14" rx="2.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M5.5 12.5h13M8.5 18.5l-1.5 2M15.5 18.5l1.5 2" />
        </g>
      )}
      {visualKey === "trn_intercity" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 12h15M15.5 7.5 19.5 12l-4 4.5" />
          <circle cx="7" cy="12" r="2" fill="currentColor" fillOpacity="0.2" />
        </g>
      )}
      {visualKey === "trn_depr" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 8 4.5 4.5 3-2.5 6 5.5" />
          <path d="M14.5 15.5h4v-4" />
        </g>
      )}
      {visualKey === "trn_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M12 8.5v7M8.5 12h7" />
        </g>
      )}

      {/* ── HYG & BTY ── */}
      {visualKey === "hyg_shampoo" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 4.2h5M12 4.2v2.6" />
          <rect x="7.2" y="8.5" width="9.6" height="11" rx="2.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M10 14h4" />
        </g>
      )}
      {visualKey === "hyg_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="7.5" width="12" height="9" rx="4.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 11.5h5" />
          <circle cx="17" cy="6" r="1.1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "hyg_men" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="5" width="12" height="5" rx="1.2" fill="currentColor" fillOpacity="0.15" />
          <path d="M12 10v9.5M9.5 7.5h5" />
        </g>
      )}
      {visualKey === "bty_beard" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 9.5a5.5 5.5 0 0 0 11 0v2.8a5.5 5.5 0 0 1-11 0V9.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 11h5" />
        </g>
      )}
      {visualKey === "hyg_women" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="13" r="6" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 6.5h6M10 13h4" />
        </g>
      )}
      {visualKey === "bty_skin" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5c-3 3.4-5 6-5 8.8a5 5 0 0 0 10 0c0-2.8-2-5.4-5-8.8Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m17 5.5.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7.7-1.6Z" />
        </g>
      )}
      {visualKey === "hyg_perfume" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6.5" y="9.5" width="11" height="10" rx="2.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 6.5h5v3h-5v-3ZM12 4.5v2" />
        </g>
      )}
      {visualKey === "hyg_dental" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 15.5h15M13.5 15.5V12h5v3.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M14.5 12v-1.5M16.5 12v-1.5M18.2 12v-1.5" />
        </g>
      )}
      {visualKey === "hyg_paper" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="5.5" width="12" height="11" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M6 12.5v6h12v-2" />
        </g>
      )}
      {visualKey === "bty_hair_men" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7.5" cy="17" r="2.3" fill="currentColor" fillOpacity="0.14" />
          <circle cx="16.5" cy="17" r="2.3" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 15 15.8 5.2M15 15 8.2 5.2" />
        </g>
      )}
      {visualKey === "bty_hair_women" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 8h11M8 8v4M10.7 8v4M13.3 8v4M16 8v4" />
          <path d="M6.5 8v8.5a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V8" fill="currentColor" fillOpacity="0.12" />
        </g>
      )}
      {visualKey === "bty_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="10.5" r="5.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 16v3.5M9.5 19.5h5" />
        </g>
      )}
      {visualKey === "bty_keratin" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8.5 5h7l-1 6h-5l-1-6Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M9.5 11h5v8.5h-5V11Z" fill="currentColor" fillOpacity="0.1" />
        </g>
      )}
      {visualKey === "bty_color" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 5.2 18.8 9.5l-7.8 7.8a3 3 0 0 1-4.2-4.2l7.7-7.9Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m6.8 17.2-1.8 2" />
        </g>
      )}
      {visualKey === "bty_makeup" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 10.5V5.2l5 2v3.3" fill="currentColor" fillOpacity="0.16" />
          <rect x="8.5" y="10.5" width="7" height="9" rx="1.5" fill="currentColor" fillOpacity="0.12" />
        </g>
      )}
      {visualKey === "bty_eyebrow" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 12c2.5-3.5 5.2-5 7.5-5s5 1.5 7.5 5c-2.5 3.5-5.2 5-7.5 5s-5-1.5-7.5-5Z" fill="currentColor" fillOpacity="0.12" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" fillOpacity="0.22" />
        </g>
      )}
      {visualKey === "bty_nail" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 10.5a4 4 0 0 1 8 0v6a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3v-6Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M10 8.5h4" />
        </g>
      )}
      {visualKey === "bty_pedicure" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 14.5c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5v2a3 3 0 0 1-3 3h-3a3 3 0 0 1-3-3v-2Z" fill="currentColor" fillOpacity="0.14" />
          <circle cx="8" cy="7.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="11" cy="6.2" r="1" fill="currentColor" stroke="none" />
          <circle cx="14" cy="6.8" r="1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "bty_laser_face" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 4.5 1.6 4.2L18 10.2l-4.4 1.6L12 16l-1.6-4.2L6 10.2l4.4-1.5L12 4.5Z" fill="currentColor" fillOpacity="0.15" />
          <path d="M6.5 18.5h11" />
        </g>
      )}
      {visualKey === "bty_laser_body" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5v4.5M8.2 6.5l2.2 3M15.8 6.5l-2.2 3" />
          <rect x="6.5" y="12.5" width="11" height="6.5" rx="2.5" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "bty_massage" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="2.5" fill="currentColor" fillOpacity="0.15" />
          <path d="M6.5 18c0-3 2.5-5 5.5-5s5.5 2 5.5 5" fill="currentColor" fillOpacity="0.12" />
        </g>
      )}

      {/* ── CLT: پوشاک ── */}
      {visualKey === "clt_personal" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m8 5.5-3.5 3 2 3 2-1.2V19h7v-8.7l2 1.2 2-3-3.5-3a4 4 0 0 1-8 0Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "clt_spouse" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 5.5h6l-1 4.5 3.5 9h-11l3.5-9-1-4.5Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "clt_kids" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8.5 5.5h7v5l1.5 8h-3.5l-1.5-4-1.5 4H7l1.5-8v-5Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "clt_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 6.5a2 2 0 1 0-2-2M4.5 15.5l7.5-5 7.5 5H4.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 15.5v3" />
        </g>
      )}
      {visualKey === "clt_sport" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.2" fill="currentColor" fillOpacity="0.13" />
          <path d="M7.5 7.5 16.5 16.5M16.5 7.5 7.5 16.5" />
        </g>
      )}
      {visualKey === "clt_underwear" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7.5h14v4l-5.5 6.5h-3L5 11.5v-4Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "clt_shoes" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 15.5h15v2.8h-15v-2.8Zm1.5 0V9.5l3.5 1.5 3.5-2.5 5.5 4v3" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "clt_bag" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 9h13l-1 10.2H6.5L5.5 9Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 9V6.8a3 3 0 0 1 6 0V9" />
        </g>
      )}
      {visualKey === "clt_watch" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="5" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 7V4.2h5V7M9.5 17v2.8h5V17M12 10v2l1.5 1" />
        </g>
      )}
      {visualKey === "clt_laundry" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 16.5h13l-1.5-5.5H8a3 3 0 0 0-2.5 5.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 11V8.5h5" />
        </g>
      )}

      {/* ── HLT: سلامت و درمان ── */}
      {visualKey === "hlt_doctor" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 5.5v4.5a4.5 4.5 0 0 0 9 0V5.5M11 14.5v2a3 3 0 0 0 6 0v-2" />
          <circle cx="17" cy="13" r="1.5" fill="currentColor" fillOpacity="0.2" />
        </g>
      )}
      {visualKey === "hlt_services" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m17.5 6.5-10 10M15.5 4.5l4 4M5.5 14.5l4 4M4.5 19.5l3-3" />
        </g>
      )}
      {visualKey === "hlt_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="7.5" width="15" height="11.5" rx="2.2" fill="currentColor" fillOpacity="0.13" />
          <path d="M9 7.5V5.2h6v2.3M12 11v4.5M9.8 13.2h4.4" />
        </g>
      )}
      {visualKey === "hlt_pharm" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m10.5 20.5 8-8a3.8 3.8 0 0 0-5.4-5.4l-8 8a3.8 3.8 0 0 0 5.4 5.4Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m9 11 5.4 5.4" />
        </g>
      )}
      {visualKey === "hlt_supplement" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="7.5" width="10" height="12" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 4.5h7v3h-7v-3ZM12 11.5v4M10 13.5h4" />
        </g>
      )}
      {visualKey === "hlt_lab" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 4.5h5M10.5 4.5v4.8L6.8 17a1.5 1.5 0 0 0 1.3 2.2h7.8a1.5 1.5 0 0 0 1.3-2.2l-3.7-7.7V4.5" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "hlt_dental" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 6.5c0-1.5 1.5-2.5 3-2.5 1 0 1.5.5 2 .5s1-.5 2-.5c1.5 0 3 1 3 2.5 0 3-1 5-1 8 0 2.5-.8 4.5-2 4.5s-1.5-2-2-3.5c-.5 1.5-.8 3.5-2 3.5s-2-2-2-4.5c0-3-1-5-1-8Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "hlt_eye" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 12c2.6-4 5.5-5.8 8.5-5.8s5.9 1.8 8.5 5.8c-2.6 4-5.5 5.8-8.5 5.8S6.1 16 3.5 12Z" fill="currentColor" fillOpacity="0.12" />
          <circle cx="12" cy="12" r="2.6" fill="currentColor" fillOpacity="0.22" />
        </g>
      )}
      {visualKey === "hlt_optics" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="8" cy="13" r="3" fill="currentColor" fillOpacity="0.14" />
          <circle cx="16" cy="13" r="3" fill="currentColor" fillOpacity="0.14" />
          <path d="M11 13h2M5 13 6.5 8M19 13l-1.5-5" />
        </g>
      )}
      {visualKey === "hlt_hospital" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="4.5" width="15" height="15" rx="3.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 8.2v7.6M8.2 12h7.6" />
        </g>
      )}
      {visualKey === "hlt_psy" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 18.8s-6.5-4-6.5-8.6A3.7 3.7 0 0 1 12 7.8a3.7 3.7 0 0 1 6.5 2.4c0 4.6-6.5 8.6-6.5 8.6Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "hlt_checkup" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 12h3.2l1.8-4 3 8 2-4H19.5" />
        </g>
      )}

      {/* ── ENT: تفریح و سفر ── */}
      {visualKey === "ent_dining" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 15.5a7.5 7.5 0 0 1 15 0h-15ZM12 5.8V8M3.5 18.5h17" fill="currentColor" fillOpacity="0.13" />
        </g>
      )}
      {visualKey === "ent_trip_short" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5a5.5 5.5 0 0 0-5.5 5.5c0 4.2 5.5 9.5 5.5 9.5s5.5-5.3 5.5-9.5A5.5 5.5 0 0 0 12 4.5Z" fill="currentColor" fillOpacity="0.14" />
          <circle cx="12" cy="10" r="2" />
        </g>
      )}
      {visualKey === "ent_travel" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6.5" y="7.5" width="11" height="11.5" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 7.5V5.2a1.2 1.2 0 0 1 1.2-1.2h2.6a1.2 1.2 0 0 1 1.2 1.2v2.3M10 11v4.5M14 11v4.5" />
        </g>
      )}
      {visualKey === "ent_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.13" />
          <path d="m14.8 9.2-1.8 4.6-4.6 1.8 1.8-4.6 4.6-1.8Z" fill="currentColor" fillOpacity="0.2" />
        </g>
      )}
      {visualKey === "ent_hotel" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 18V7.5M4.5 14.5h15V18M19.5 14.5v-3.2a2 2 0 0 0-2-2h-7v5.2" fill="currentColor" fillOpacity="0.13" />
          <circle cx="7.5" cy="11.5" r="1.3" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "ent_nature" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5 5.5 16h13L12 4.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 16v3.5" />
        </g>
      )}
      {visualKey === "ent_cinema" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="5.5" width="15" height="13" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="m10.5 9.5 4.5 2.5-4.5 2.5V9.5Z" fill="currentColor" fillOpacity="0.22" />
        </g>
      )}
      {visualKey === "ent_sport" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 9v6M17.5 9v6M4.5 10.5v3M19.5 10.5v3M6.5 12h11" />
        </g>
      )}
      {visualKey === "ent_activity" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7h14v3.2a1.8 1.8 0 0 0 0 3.6V17H5v-3.2a1.8 1.8 0 0 0 0-3.6V7Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M10 10v4M14 10v4" />
        </g>
      )}
      {visualKey === "ent_fun" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="8.5" width="15" height="8" rx="4" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 11v3M7 12.5h3" />
          <circle cx="15.5" cy="11.5" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="14" cy="13.5" r="0.8" fill="currentColor" stroke="none" />
        </g>
      )}

      {/* ── COM: ارتباطات و دیجیتال ── */}
      {visualKey === "com_mobile" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="4.2" width="10" height="15.6" rx="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M10.5 16.8h3" />
        </g>
      )}
      {visualKey === "com_internet" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.13" />
          <path d="M4.5 12h15M12 4.5a11 11 0 0 1 0 15M12 4.5a11 11 0 0 0 0 15" />
        </g>
      )}
      {visualKey === "com_sub" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="5.5" width="15" height="13" rx="2.5" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 10h7M8.5 14h4.5" />
        </g>
      )}
      {visualKey === "com_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 17V13M9.5 17V10M14 17V7M18.5 17V4.5" />
        </g>
      )}
      {visualKey === "com_software" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="5.5" width="15" height="13" rx="2.2" fill="currentColor" fillOpacity="0.13" />
          <path d="m9.5 10-2.5 2 2.5 2M14.5 10l2.5 2-2.5 2" />
        </g>
      )}
      {visualKey === "com_cloud" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 17.5h9.5a3.5 3.5 0 0 0 .5-7 5 5 0 0 0-9.6-1A3.8 3.8 0 0 0 7.5 17.5Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "com_news" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="M8 9h8M8 12.5h5M8 15.5h8" />
        </g>
      )}
      {visualKey === "com_ai" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 4.2 1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8 1.8-5Z" fill="currentColor" fillOpacity="0.16" />
        </g>
      )}

      {/* ── FAM: خانواده ── */}
      {visualKey === "fam_spouse" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 18.5s-6.5-3.8-6.5-8.4A3.6 3.6 0 0 1 12 7.8a3.6 3.6 0 0 1 6.5 2.3c0 4.6-6.5 8.4-6.5 8.4Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "fam_help" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5.5 14h8.5a2.5 2.5 0 0 1 2.5 2.5H6a2 2 0 0 1-2-2V11h3.5l2 3Z" fill="currentColor" fillOpacity="0.14" />
          <circle cx="14.5" cy="8.5" r="2.5" fill="currentColor" fillOpacity="0.16" />
        </g>
      )}
      {visualKey === "fam_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m4.5 11.5 7.5-6 7.5 6v7.5h-15v-7.5Z" fill="currentColor" fillOpacity="0.13" />
          <path d="M12 14.5v-3M10.5 13h3" />
        </g>
      )}
      {visualKey === "fam_child" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8.5" r="3" fill="currentColor" fillOpacity="0.14" />
          <path d="M6.5 18.5a5.5 5.5 0 0 1 11 0" />
        </g>
      )}
      {visualKey === "fam_elder" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9.5" cy="7" r="2.2" fill="currentColor" fillOpacity="0.15" />
          <path d="M7.5 19v-6.5l3-2.5 2.5 2.5V19M15.5 12v7M15.5 12a1.5 1.5 0 0 1 3 0" />
        </g>
      )}
      {visualKey === "fam_toys" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="10.5" width="13" height="8" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M8 10.5V8h3v2.5M13 10.5V8h3v2.5" />
        </g>
      )}
      {visualKey === "fam_host" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 11.5h11a5.5 5.5 0 0 1-11 0Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 19h6M12 17v2" />
        </g>
      )}
      {visualKey === "fam_events" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 19 8.5 7l7 9.5L6 19Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m14 5 2 2M17.5 8l2-.5M15.5 11l1.5 1.5" />
        </g>
      )}
      {visualKey === "fam_pet" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 12.5c-2.2 0-4 1.6-4 3.5 0 1.2 1 2 2 2 .8 0 1.3-.3 2-.3s1.2.3 2 .3c1 0 2-.8 2-2 0-1.9-1.8-3.5-4-3.5Z" fill="currentColor" fillOpacity="0.15" />
          <circle cx="7.5" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="10.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="13.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="16.5" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
        </g>
      )}

      {/* ── INS & FIN ── */}
      {visualKey === "ins_social" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2 5.2 7v5.2c0 4.2 2.9 7.3 6.8 8.3 3.9-1 6.8-4.1 6.8-8.3V7L12 4.2Z" fill="currentColor" fillOpacity="0.14" />
          <circle cx="12" cy="10.5" r="1.8" />
          <path d="M9.5 15.2a2.5 2.5 0 0 1 5 0" />
        </g>
      )}
      {visualKey === "ins_health" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2 5.2 7v5.2c0 4.2 2.9 7.3 6.8 8.3 3.9-1 6.8-4.1 6.8-8.3V7L12 4.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 9.2v4.6M9.7 11.5h4.6" />
        </g>
      )}
      {visualKey === "ins_life" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2 5.2 7v5.2c0 4.2 2.9 7.3 6.8 8.3 3.9-1 6.8-4.1 6.8-8.3V7L12 4.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 15.2s-3-1.8-3-3.8a1.7 1.7 0 0 1 3-1.1 1.7 1.7 0 0 1 3 1.1c0 2-3 3.8-3 3.8Z" />
        </g>
      )}
      {visualKey === "ins_home" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2 5.2 7v5.2c0 4.2 2.9 7.3 6.8 8.3 3.9-1 6.8-4.1 6.8-8.3V7L12 4.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m9.2 12 2.8-2.2 2.8 2.2v3H9.2v-3Z" />
        </g>
      )}
      {visualKey === "ins_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.2 5.2 7v5.2c0 4.2 2.9 7.3 6.8 8.3 3.9-1 6.8-4.1 6.8-8.3V7L12 4.2Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m9.5 12.2 1.8 1.8 3.6-3.6" />
        </g>
      )}
      {visualKey === "fin_bank" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6.5" width="16" height="11" rx="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M4 10.5h16M7.5 14.5h4" />
        </g>
      )}
      {visualKey === "fin_fee" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="7.5" fill="currentColor" fillOpacity="0.13" />
          <path d="m9 15 6-6" />
          <circle cx="9.2" cy="9.2" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="14.8" r="1" fill="currentColor" stroke="none" />
        </g>
      )}
      {visualKey === "fin_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9.5" cy="12" r="5" fill="currentColor" fillOpacity="0.14" />
          <circle cx="15" cy="12" r="5" fill="currentColor" fillOpacity="0.1" />
        </g>
      )}

      {/* ── EDU: آموزش ── */}
      {visualKey === "edu_tuition" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3.5 9.8 8.5-3.8 8.5 3.8-8.5 3.8-8.5-3.8Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M7 11.5v4c0 1.4 2.2 2.4 5 2.4s5-1 5-2.4v-4" />
        </g>
      )}
      {visualKey === "edu_course" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="5.5" width="15" height="10.5" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="m10.5 8.5 3.5 2.2-3.5 2.2V8.5ZM8 19h8" />
        </g>
      )}
      {visualKey === "edu_exam" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="4.5" width="13" height="15" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="m8.8 10.5 1.8 1.8 3.6-3.6M8.8 15.2h6.4" />
        </g>
      )}
      {visualKey === "edu_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="10" r="4.8" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.5 14.5v5l2.5-1.5 2.5 1.5v-5" />
        </g>
      )}
      {visualKey === "edu_lang" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 6.5h14v9.5H9.5L5 19.5V6.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 10.5h6M9 13h4" />
        </g>
      )}
      {visualKey === "edu_book" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 6.5c-2.2-1.4-5.2-1.6-7.5-.8v11.8c2.3-.8 5.3-.6 7.5.8 2.2-1.4 5.2-1.6 7.5-.8V5.7c-2.3-.8-5.3-.6-7.5.8Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 6.5v11.8" />
        </g>
      )}
      {visualKey === "edu_tools" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m14.8 5.2 4 4L9.2 18.8H5.2v-4l9.6-9.6Z" fill="currentColor" fillOpacity="0.14" />
          <path d="m12.5 7.5 4 4" />
        </g>
      )}

      {/* ── WRK: هزینه‌های شغلی ── */}
      {visualKey === "wrk_tools" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="8" width="15" height="11" rx="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M9.2 8V6.2a1.6 1.6 0 0 1 1.6-1.6h2.4a1.6 1.6 0 0 1 1.6 1.6V8M4.5 12.8h15" />
        </g>
      )}
      {visualKey === "wrk_software" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="5.5" width="15" height="10.5" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="m9.5 9.5-2 1.8 2 1.8M14.5 9.5l2 1.8-2 1.8M8 19h8" />
        </g>
      )}
      {visualKey === "wrk_services" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="9" r="2.6" fill="currentColor" fillOpacity="0.14" />
          <circle cx="15.5" cy="10.5" r="2.1" fill="currentColor" fillOpacity="0.14" />
          <path d="M4.5 18.5a4.5 4.5 0 0 1 9 0M14 18.5a3.5 3.5 0 0 1 5.5-2.2" />
        </g>
      )}
      {visualKey === "wrk_ads" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 10.5v3h3.5l7.5 3.5V7l-7.5 3.5H5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M18.5 10v4" />
        </g>
      )}
      {visualKey === "wrk_cowork" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 11.5h15v7M6.5 11.5V19M17.5 11.5V19M9 7.5h6v4H9v-4Z" fill="currentColor" fillOpacity="0.13" />
        </g>
      )}
      {visualKey === "wrk_commute" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7" cy="17" r="2" fill="currentColor" fillOpacity="0.15" />
          <circle cx="17" cy="7" r="2" fill="currentColor" fillOpacity="0.15" />
          <path d="M9 17h4a2 2 0 0 0 2-2V9a2 2 0 0 1 2-2" />
        </g>
      )}
      {visualKey === "wrk_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="4.5" width="12" height="15" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="M9 8.5h6M9 12h6M9 15.5h3.5" />
        </g>
      )}

      {/* ── TAX: مالیات و امور اداری ── */}
      {visualKey === "tax_tax" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5.5" y="4.5" width="13" height="15" rx="2.2" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.8 9h6.4M8.8 12.2h6.4M8.8 15.4h4" />
        </g>
      )}
      {visualKey === "tax_municipal" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 9.2 12 4.8l7.5 4.4h-15Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M6.8 11.5v6M10.3 11.5v6M13.7 11.5v6M17.2 11.5v6M4.5 19.5h15" />
        </g>
      )}
      {visualKey === "tax_docs" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6.5" y="4.5" width="11" height="15" rx="2" fill="currentColor" fillOpacity="0.14" />
          <circle cx="12" cy="10.5" r="2" />
          <path d="M9 15.5h6" />
        </g>
      )}
      {visualKey === "tax_legal" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5v14M6.5 8h11M8.5 19h7" />
          <path d="m6.5 8-2 5h4l-2-5ZM17.5 8l-2 5h4l-2-5Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "tax_admin" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8.5 11.5a3.5 3.5 0 0 1 7 0c0 1.8-1 2.5-1 3.5h-5c0-1-1-1.7-1-3.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M6.5 18.5h11v-2h-11v2Z" />
        </g>
      )}
      {visualKey === "tax_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="6.5" width="15" height="11.5" rx="2" fill="currentColor" fillOpacity="0.13" />
          <path d="M4.5 10h7l1.5 2h6.5" />
        </g>
      )}

      {/* ── SOC: هدایا و امور اجتماعی ── */}
      {visualKey === "soc_gift" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="10.2" width="14" height="9.2" rx="2" fill="currentColor" fillOpacity="0.14" />
          <path d="M4 10.2h16V7.4H4v2.8ZM12 7.4v12" />
          <path d="M12 7.4c-1.8 0-3-1-3-2.1a1.3 1.3 0 0 1 2.4-.6L12 7.4Zm0 0c1.8 0 3-1 3-2.1a1.3 1.3 0 0 0-2.4-.6L12 7.4Z" />
        </g>
      )}
      {visualKey === "soc_social" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="8" cy="12" r="2.2" fill="currentColor" fillOpacity="0.15" />
          <circle cx="16" cy="7.5" r="2.2" fill="currentColor" fillOpacity="0.15" />
          <circle cx="16" cy="16.5" r="2.2" fill="currentColor" fillOpacity="0.15" />
          <path d="m10 11 4-2.5M10 13l4 2.5" />
        </g>
      )}
      {visualKey === "soc_other" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="m12 4.5 2.1 4.4 4.9.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8L5 9.6l4.9-.7L12 4.5Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "soc_charity" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16.8s-6-3.7-6-8A3.4 3.4 0 0 1 12 6.6a3.4 3.4 0 0 1 6 2.2c0 4.3-6 8-6 8Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M4.5 19.5h15" />
        </g>
      )}
      {visualKey === "soc_religious" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 5.2a6.8 6.8 0 1 0 3.8 11.8 5.5 5.5 0 0 1-3.8-11.8Z" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}

      {/* ── MSC: متفرقه ── */}
      {visualKey === "msc_misc" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.8" y="4.8" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.14" />
          <rect x="13.2" y="4.8" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.14" />
          <rect x="4.8" y="13.2" width="6" height="6" rx="1.6" fill="currentColor" fillOpacity="0.14" />
          <circle cx="16.2" cy="16.2" r="3" fill="currentColor" fillOpacity="0.14" />
        </g>
      )}
      {visualKey === "msc_emergency" && (
        <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4.5 4.2 18.5h15.6L12 4.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 10v3.8" />
          <circle cx="12" cy="16.2" r="0.8" fill="currentColor" stroke="none" />
        </g>
      )}
    </svg>
  );
}

export function ExpenseLogo({
  categoryCode,
  categoryName,
  groupCode,
  customColor,
  size = 34,
  variant = "badge",
}: {
  categoryCode?: string | null;
  categoryName?: string | null;
  groupCode?: string | null;
  customColor?: string | null;
  size?: number;
  variant?: "badge" | "review" | "tile";
}) {
  const spec = resolveExpenseVisual(categoryCode, categoryName, groupCode, customColor);
  const iconSize = Math.round(size * (variant === "review" ? 0.56 : variant === "tile" ? 0.56 : 0.58));

  if (variant === "review") {
    return (
      <span
        className="txr-rv-node-logo txr-rv-kashi"
        style={{ width: size, height: size, "--rv-c": spec.color } as CSSProperties}
        aria-hidden="true"
      >
        <ExpenseGlyph visualKey={spec.key} size={iconSize} />
      </span>
    );
  }

  if (variant === "tile") {
    return (
      <span
        className="txr-tile-icon"
        style={{ width: size, height: size, "--tile": spec.color } as CSSProperties}
        aria-hidden="true"
      >
        <ExpenseGlyph visualKey={spec.key} size={iconSize} />
      </span>
    );
  }

  return (
    <span
      className="exp-cat-ico"
      style={{ width: size, height: size, "--tile": spec.color } as CSSProperties}
      aria-hidden="true"
    >
      <ExpenseGlyph visualKey={spec.key} size={iconSize} />
    </span>
  );
}
