import { PrismaClient, DiscountType, Role } from '@prisma/client';
import argon2 from 'argon2';
import { encryptSensitive } from '../src/utils/crypto';

const prisma = new PrismaClient();

async function hashPass(pw: string) {
  return argon2.hash(pw, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

async function main() {
  console.log('Seeding ConsumerHub catalog, staff, and store policy (zero dummy customers/orders)...');

  // 1. Seed Staff Accounts (Admin, Order Manager, Dispatch Manager)
  const adminPasswordHash = await hashPass('Admin@123');
  const orderManagerPasswordHash = await hashPass('OrderMgr@123');
  const dispatchManagerPasswordHash = await hashPass('Dispatch@123');

  await prisma.user.upsert({
    where: { email: 'admin@consumerhub.in' },
    update: {},
    create: {
      name: 'Aarav Mehta (Admin)',
      email: 'admin@consumerhub.in',
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      phoneEncrypted: encryptSensitive('+919876543210'),
      phoneLast4: '3210',
    },
  });

  await prisma.user.upsert({
    where: { email: 'ordermanager@consumerhub.in' },
    update: {},
    create: {
      name: 'Neha Verma (Order Manager)',
      email: 'ordermanager@consumerhub.in',
      passwordHash: orderManagerPasswordHash,
      role: Role.ORDER_MANAGER,
      phoneEncrypted: encryptSensitive('+919876501122'),
      phoneLast4: '1122',
    },
  });

  await prisma.user.upsert({
    where: { email: 'dispatch@consumerhub.in' },
    update: {},
    create: {
      name: 'Karan Singh (Dispatch Manager)',
      email: 'dispatch@consumerhub.in',
      passwordHash: dispatchManagerPasswordHash,
      role: Role.DISPATCH_MANAGER,
      phoneEncrypted: encryptSensitive('+919876503344'),
      phoneLast4: '3344',
    },
  });

  // 2. Seed Categories
  const categoriesData = [
    {
      name: 'Audio & Tech',
      slug: 'audio-tech',
      description: 'Studio-grade wireless audio, smart desk gear, and precision accessories.',
      image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
    },
    {
      name: 'Home & Living',
      slug: 'home-living',
      description: 'Minimalist ceramic essentials, warm lighting, and artisanal home objects.',
      image: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=900&q=80',
    },
    {
      name: 'Everyday Carry',
      slug: 'everyday-carry',
      description: 'Weatherproof modular backpacks, sleek wallets, and travel organizers.',
      image: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80',
    },
    {
      name: 'Personal Care',
      slug: 'personal-care',
      description: 'Clean botanical skincare and grooming formulas crafted without fillers.',
      image: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80',
    },
    {
      name: 'Smart Wellness',
      slug: 'smart-wellness',
      description: 'Hydration flasks, posture tools, and mindful recovery gear.',
      image: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=80',
    },
  ];

  const categories: Record<string, string> = {};
  for (const cat of categoriesData) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
    categories[cat.slug] = saved.id;
  }

  // 3. Seed Products & Inventory
  const productsData = [
    {
      name: 'Aether Studio ANC Headphones',
      slug: 'aether-studio-anc-headphones',
      description:
        'Engineered with 40mm beryllium-coated drivers and adaptive hybrid active noise cancellation. Crafted with memory-foam protein leather earcups and anodized aluminum yokes for 45 hours of effortless listening.',
      specifications: {
        Drivers: '40mm Dynamic Beryllium',
        'Battery Life': '45 Hours (ANC On)',
        Connectivity: 'Bluetooth 5.3 + USB-C Lossless',
        Weight: '248g',
        Warranty: '2 Years Direct Replacement',
      },
      price: 12999,
      discountPrice: 9499,
      images: [
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: true,
      isBestSeller: true,
      averageRating: 4.8,
      reviewCount: 2,
      salesCount: 142,
      tags: ['audio', 'headphones', 'wireless', 'anc'],
      categorySlug: 'audio-tech',
      sku: 'CH-AUD-001',
      stock: 42,
    },
    {
      name: 'Kanso Tactile Mechanical Keyboard',
      slug: 'kanso-tactile-mechanical-keyboard',
      description:
        'A gasket-mounted 75% wireless mechanical keyboard milled from solid aluminum. Pre-lubed tactile switches and PBT dye-sub keycaps deliver a muted, satisfying acoustic profile for deep focus work.',
      specifications: {
        Layout: '75% Compact (84 Keys)',
        Switches: 'Hot-Swappable Tactile',
        Chassis: 'CNC Anodized Aluminum',
        Battery: '4000mAh Rechargeable',
        Compatibility: 'macOS, Windows, Linux',
      },
      price: 8999,
      discountPrice: 7499,
      images: [
        'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: true,
      isBestSeller: true,
      averageRating: 4.9,
      reviewCount: 1,
      salesCount: 98,
      tags: ['keyboard', 'desk', 'wireless', 'tech'],
      categorySlug: 'audio-tech',
      sku: 'CH-AUD-002',
      stock: 25,
    },
    {
      name: 'Solis Ambient Desk Lamp',
      slug: 'solis-ambient-desk-lamp',
      description:
        'Architectural solid-brass and frosted glass table lamp with stepless warm-to-daylight dimming (2700K–5000K). Designed to eliminate screen glare and elevate evening workspaces.',
      specifications: {
        'Color Temp': '2700K - 5000K Stepless',
        CRI: '97+ High Color Accuracy',
        Material: 'Brushed Brass & Opal Glass',
        Power: '12W USB-C PD',
      },
      price: 4999,
      discountPrice: 3899,
      images: [
        'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: true,
      isBestSeller: false,
      averageRating: 4.7,
      reviewCount: 1,
      salesCount: 64,
      tags: ['lamp', 'lighting', 'home', 'desk'],
      categorySlug: 'home-living',
      sku: 'CH-HOM-001',
      stock: 18,
    },
    {
      name: 'Kyoto Stoneware Pour-Over Set',
      slug: 'kyoto-stoneware-pour-over-set',
      description:
        'Hand-glazed matte stoneware coffee dripper and matching 500ml carafe. Retains optimal thermal stability during extraction for rich, clean specialty coffee at home.',
      specifications: {
        Capacity: '500ml Carafe',
        Material: 'High-Fire Matte Stoneware',
        Care: 'Dishwasher & Microwave Safe',
        Includes: 'Dripper, Carafe, 40 Paper Filters',
      },
      price: 2799,
      discountPrice: 2199,
      images: [
        'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: false,
      isBestSeller: true,
      averageRating: 4.8,
      reviewCount: 1,
      salesCount: 115,
      tags: ['coffee', 'ceramic', 'kitchen', 'home'],
      categorySlug: 'home-living',
      sku: 'CH-HOM-002',
      stock: 7, // Intentionally low stock to trigger admin low-stock alert badge!
    },
    {
      name: 'Nomad 22L Weatherproof Backpack',
      slug: 'nomad-22l-weatherproof-backpack',
      description:
        'Built from recycled 900D ballistic Cordura with YKK AquaGuard zippers and a suspended 16-inch laptop vault. Structured silhouette stands upright on its own during commutes and flights.',
      specifications: {
        Volume: '22 Liters',
        Fabric: '900D Recycled Ballistic Nylon',
        'Laptop Sleeve': 'Up to 16-inch Padded',
        Weight: '1.05 kg',
      },
      price: 6499,
      discountPrice: 4999,
      images: [
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: true,
      isBestSeller: true,
      averageRating: 4.9,
      reviewCount: 1,
      salesCount: 132,
      tags: ['backpack', 'travel', 'edc', 'waterproof'],
      categorySlug: 'everyday-carry',
      sku: 'CH-EDC-001',
      stock: 33,
    },
    {
      name: 'Vanguard Slim RFID Leather Wallet',
      slug: 'vanguard-slim-rfid-leather-wallet',
      description:
        'Full-grain vegetable-tanned leather bi-fold with integrated RFID shielding and quick-pull tab for your 2 most-used cards. Holds up to 10 cards and flat bills without pocket bulk.',
      specifications: {
        Material: 'Full-Grain Vegetable-Tanned Leather',
        Protection: 'RFID / NFC Blocking Lining',
        Capacity: '6–10 Cards + Cash',
        Dimensions: '98mm x 74mm x 9mm',
      },
      price: 2499,
      discountPrice: 1799,
      images: [
        'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: false,
      isBestSeller: false,
      averageRating: 4.6,
      reviewCount: 0,
      salesCount: 54,
      tags: ['wallet', 'leather', 'rfid', 'edc'],
      categorySlug: 'everyday-carry',
      sku: 'CH-EDC-002',
      stock: 55,
    },
    {
      name: 'Botanica Niacinamide Daily Serum',
      slug: 'botanica-niacinamide-daily-serum',
      description:
        'A lightweight 10% Niacinamide + 1% Zinc PCA + Centella Asiatica clinical-botanical serum formulated to visibly refine pores, balance sebum, and strengthen your skin barrier.',
      specifications: {
        Volume: '30 ml / 1.0 fl oz',
        'Key Actives': '10% Niacinamide, Zinc PCA, Centella',
        Formulation: 'Fragrance-Free, Cruelty-Free, Vegan',
        'Skin Type': 'All Skin Types',
      },
      price: 1299,
      discountPrice: 999,
      images: [
        'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: true,
      isBestSeller: true,
      averageRating: 4.7,
      reviewCount: 1,
      salesCount: 210,
      tags: ['skincare', 'serum', 'clean-beauty', 'personal-care'],
      categorySlug: 'personal-care',
      sku: 'CH-PRC-001',
      stock: 68,
    },
    {
      name: 'PureMist Ultrasonic Aroma Diffuser',
      slug: 'puremist-ultrasonic-aroma-diffuser',
      description:
        'Whisper-quiet ceramic ultrasonic diffuser with automatic waterless shut-off and 4-hour / 8-hour mist intervals. Turns any bedroom or studio into a calm sanctuary.',
      specifications: {
        Tank: '280ml BPA-Free Reservoir',
        Runtime: 'Up to 10 Hours Continuous',
        Noise: '< 22 dB Whisper Quiet',
        Finish: 'Handcrafted Matte Ceramic',
      },
      price: 3499,
      discountPrice: 2699,
      images: [
        'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: false,
      isBestSeller: false,
      averageRating: 4.5,
      reviewCount: 0,
      salesCount: 47,
      tags: ['wellness', 'diffuser', 'aroma', 'home'],
      categorySlug: 'smart-wellness',
      sku: 'CH-WLN-001',
      stock: 22,
    },
    {
      name: 'ThermoCore Copper Vacuum Flask (750ml)',
      slug: 'thermocore-copper-vacuum-flask',
      description:
        'Triple-wall copper-lined 18/8 stainless steel insulated bottle that keeps water ice-cold for 36 hours or chai piping hot for 18 hours with zero exterior condensation.',
      specifications: {
        Capacity: '750 ml',
        Insulation: 'Triple-Wall Copper Vacuum',
        Material: 'Food-Grade 304 Stainless Steel',
        Finish: 'Scratch-Resistant Powder Coat',
      },
      price: 1599,
      discountPrice: 1199,
      images: [
        'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1523362628745-0c100150b504?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: false,
      isBestSeller: true,
      averageRating: 4.8,
      reviewCount: 0,
      salesCount: 185,
      tags: ['bottle', 'hydration', 'wellness', 'travel'],
      categorySlug: 'smart-wellness',
      sku: 'CH-WLN-002',
      stock: 90,
    },
    {
      name: 'PulseMini Portable USB-C DAC & Amp',
      slug: 'pulsemimi-portable-dac-amp',
      description:
        'Pocket-sized 32-bit/384kHz lossless audio DAC with dual 3.5mm and balanced 4.4mm outputs. Unlocks studio clarity for IEMs and high-impedance headphones directly from your phone or laptop.',
      specifications: {
        'DAC Chip': 'Dual ESS Sabre Reference',
        Resolution: '32-bit / 384kHz PCM, DSD256',
        Outputs: '3.5mm SE + 4.4mm Balanced',
        Housing: 'CNC Bead-Blasted Aluminum',
      },
      price: 5499,
      discountPrice: null,
      images: [
        'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=80',
      ],
      isFeatured: false,
      isBestSeller: false,
      averageRating: 4.7,
      reviewCount: 0,
      salesCount: 38,
      tags: ['dac', 'audio', 'audiophile', 'usb-c'],
      categorySlug: 'audio-tech',
      sku: 'CH-AUD-003',
      stock: 6, // Low stock alert item
    },
  ];

  for (const p of productsData) {
    await prisma.product.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        description: p.description,
        specifications: p.specifications,
        price: p.price,
        discountPrice: p.discountPrice,
        images: p.images,
        isFeatured: p.isFeatured,
        isBestSeller: p.isBestSeller,
        tags: p.tags,
        categoryId: categories[p.categorySlug],
      },
      create: {
        name: p.name,
        slug: p.slug,
        description: p.description,
        specifications: p.specifications,
        price: p.price,
        discountPrice: p.discountPrice,
        images: p.images,
        isFeatured: p.isFeatured,
        isBestSeller: p.isBestSeller,
        averageRating: 0,
        reviewCount: 0,
        salesCount: 0,
        tags: p.tags,
        categoryId: categories[p.categorySlug],
        inventory: {
          create: {
            sku: p.sku,
            quantity: p.stock,
            lowStockThreshold: 10,
          },
        },
      },
    });
  }

  // 4. Seed Coupons
  const couponsData = [
    {
      code: 'WELCOME15',
      description: '15% off on your first ConsumerHub D2C order (up to ₹1,500)',
      discountType: DiscountType.PERCENTAGE,
      discountValue: 15,
      minOrderAmount: 999,
      maxDiscountAmount: 1500,
      usageLimit: 500,
      isActive: true,
    },
    {
      code: 'SAVE500',
      description: 'Flat ₹500 off on orders above ₹3,999',
      discountType: DiscountType.FIXED,
      discountValue: 500,
      minOrderAmount: 3999,
      maxDiscountAmount: 500,
      usageLimit: 200,
      isActive: true,
    },
  ];

  for (const c of couponsData) {
    await prisma.coupon.upsert({
      where: { code: c.code },
      update: c,
      create: c,
    });
  }

  // 5. Seed Default Store Settings
  await prisma.storeSetting.upsert({
    where: { key: 'store_policy' },
    update: {},
    create: {
      key: 'store_policy',
      value: {
        storeName: 'ConsumerHub Direct',
        supportEmail: 'support@consumerhub.in',
        returnWindowDays: 7,
        freeShippingThreshold: 999,
        standardShippingFee: 79,
        autoConfirmPaidOrders: true,
      },
    },
  });

  console.log('Seed completed cleanly (no fake customers or orders created).');
  console.log('Admin login: admin@consumerhub.in / Admin@123');
  console.log('Order Manager: ordermanager@consumerhub.in / OrderMgr@123');
  console.log('Dispatch Manager: dispatch@consumerhub.in / Dispatch@123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
