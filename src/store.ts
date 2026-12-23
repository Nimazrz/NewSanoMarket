import bcrypt from 'bcryptjs';
import type {
  Address,
  CategoryChoice,
  Comment,
  CustomUser,
  Order,
  OrderItem,
  PaymentSession,
  Product,
  ProductImage,
  ProductInfo,
  ProductRating,
} from './types.js';

// Exact choices from market/models.py Product.Category
export const PRODUCT_CATEGORIES: CategoryChoice[] = [
  { key: 'electronics', label: 'کالای دیجیتال' },
  { key: 'clothing', label: 'پوشاک' },
  { key: 'books', label: 'کتاب و لوازم تحریر' },
  { key: 'home_appliances', label: 'لوازم خانگی' },
  { key: 'beauty', label: 'آرایشی و بهداشتی' },
  { key: 'toys', label: 'اسباب‌بازی و کودک' },
  { key: 'sports', label: 'ورزشی و سفر' },
  { key: 'food', label: 'خواروبار' },
  { key: 'automotive', label: 'خودرو و موتور' },
  { key: 'jewelry', label: 'زیورآلات و اکسسوری' },
  { key: 'furniture', label: 'مبلمان و دکوراسیون' },
  { key: 'medical', label: 'تجهیزات پزشکی' },
  { key: 'music', label: 'موسیقی و آلات موسیقی' },
  { key: 'others', label: 'چیز های دیگر' },
];

export const ORDER_STATUS_CHOICES = [
  { key: 'awaiting_payment', label: 'در انتظار پرداخت' },
  { key: 'paid', label: 'پرداخت شده' },
  { key: 'shipping', label: 'در حال ارسال' },
  { key: 'delivered', label: 'تحویل داده شده' },
  { key: 'cancelled', label: 'لغو شده' },
  { key: 'returned', label: 'مرجوع شده' },
];

// Mocked in-memory Redis store with TTL (replaces redis.Redis for OTP verification)
interface RedisEntry {
  value: Record<string, string>;
  expiresAt: number | null;
}

class MockRedis {
  private store = new Map<string, RedisEntry>();

  private cleanup(key: string): void {
    const entry = this.store.get(key);
    if (entry && entry.expiresAt !== null && Date.now() > entry.expiresAt) {
      this.store.delete(key);
    }
  }

  exists(key: string): boolean {
    this.cleanup(key);
    return this.store.has(key);
  }

  hset(key: string, mapping: Record<string, string>): void {
    this.cleanup(key);
    const existing = this.store.get(key);
    this.store.set(key, {
      value: { ...(existing?.value ?? {}), ...mapping },
      expiresAt: existing?.expiresAt ?? null,
    });
  }

  hget(key: string, field: string): string | null {
    this.cleanup(key);
    return this.store.get(key)?.value[field] ?? null;
  }

  expire(key: string, seconds: number): void {
    const entry = this.store.get(key);
    if (entry) {
      entry.expiresAt = Date.now() + seconds * 1000;
    }
  }

  del(key: string): void {
    this.store.delete(key);
  }
}

export const redisStore = new MockRedis();

// In-memory relational store (replaces PostgreSQL; data resets on restart)
export const db = {
  users: new Map<number, CustomUser>(),
  addresses: new Map<number, Address>(),
  products: new Map<number, Product>(),
  productInfo: new Map<number, ProductInfo>(),
  productImages: new Map<number, ProductImage>(),
  productRatings: new Map<number, ProductRating>(),
  comments: new Map<number, Comment>(),
  orders: new Map<number, Order>(),
  orderItems: new Map<number, OrderItem>(),
  payments: new Map<string, PaymentSession>(),
};

const counters = {
  users: 1,
  addresses: 1,
  products: 1,
  productInfo: 1,
  productImages: 1,
  productRatings: 1,
  comments: 1,
  orders: 1,
  orderItems: 1,
};

export function nextId(table: keyof typeof counters): number {
  return counters[table]++;
}

// Mirrors market/signals.py update_offer_price
export function computeOfferPrice(price: number, offer: number | null | undefined): {
  offer: number | null;
  offer_price: number | null;
} {
  if (price <= 0) {
    throw new Error('Price must be a positive integer.');
  }
  if (!offer || offer === 0) {
    return { offer: null, offer_price: null };
  }
  if (offer < 0 || offer > 100) {
    throw new Error('Offer percentage must be between 0 and 100.');
  }
  const discountAmount = (offer / 100) * price;
  return {
    offer,
    offer_price: Math.floor(price - discountAmount),
  };
}

export function getAverageRating(productId: number): number | null {
  const ratings = Array.from(db.productRatings.values()).filter((r) => r.product === productId);
  if (ratings.length === 0) return null;
  const sum = ratings.reduce((acc, r) => acc + r.stars, 0);
  return Number((sum / ratings.length).toFixed(2));
}

export function getOrderingPrice(product: Product): number {
  return product.offer_price !== null && product.offer_price > 0
    ? product.offer_price
    : product.price;
}

export function updateOrderTotalPrice(orderId: number): number {
  const order = db.orders.get(orderId);
  if (!order) return 0;
  const total = Array.from(db.orderItems.values())
    .filter((item) => item.order === orderId)
    .reduce((acc, item) => acc + item.price * item.quantity, 0);
  order.total_price = total;
  order.updated = new Date().toISOString();
  return total;
}

export function serializeAddress(address: Address) {
  return {
    id: address.id,
    province: address.province,
    city: address.city,
    postal_code: address.postal_code,
    address: address.address,
    custom_user: address.custom_user,
  };
}

export function serializeProduct(product: Product, baseUrl: string) {
  const info = Array.from(db.productInfo.values())
    .filter((i) => i.product === product.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((i) => ({ title: i.title, text: i.text }));

  const images = Array.from(db.productImages.values())
    .filter((img) => img.product === product.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((img) => ({
      product: img.product,
      image_url: img.image_file ? `${baseUrl}${img.image_file}` : null,
      title: img.title,
      description: img.description,
    }));

  const comments = Array.from(db.comments.values())
    .filter((c) => c.product === product.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((c) => ({
      id: c.id,
      user: c.user,
      product: c.product,
      title: c.title,
      text: c.text,
    }));

  return {
    id: product.id,
    name: product.name,
    owner: product.owner,
    category: product.category,
    price: product.price,
    offer: product.offer,
    offer_price: product.offer_price,
    description: product.description,
    inventory: product.inventory,
    sold_count: product.sold_count,
    info,
    images,
    average_rating: getAverageRating(product.id),
    comments,
  };
}

export function serializeOrder(order: Order) {
  const address = order.address !== null ? db.addresses.get(order.address) ?? null : null;
  const items = Array.from(db.orderItems.values())
    .filter((item) => item.order === order.id)
    .map((item) => ({
      id: item.id,
      order: item.order,
      product: item.product,
      price: item.price,
      quantity: item.quantity,
      get_cost: item.price * item.quantity,
    }));

  return {
    id: order.id,
    buyer: order.buyer,
    address: address
      ? {
          province: address.province,
          city: address.city,
          postal_code: address.postal_code,
          address: address.address,
        }
      : null,
    first_name: order.first_name,
    last_name: order.last_name,
    phone: order.phone,
    created: order.created,
    updated: order.updated,
    status: order.status,
    items,
    total_price: order.total_price,
  };
}

// Seed initial demo users and catalog referencing existing /media/None/*.jpeg images
function seed(): void {
  const now = new Date().toISOString();
  const sellerHash = bcrypt.hashSync('seller1234', 10);
  const buyerHash = bcrypt.hashSync('buyer1234', 10);

  const seller: CustomUser = {
    id: nextId('users'),
    phone: '09120000001',
    first_name: 'Sano',
    last_name: 'Seller',
    email: 'seller@sanomarket.local',
    password_hash: sellerHash,
    is_seller: true,
    national_code: '0012345678',
    is_staff: true,
    is_active: true,
    date_joined: now,
    last_login: now,
    created_at: now,
    updated_at: now,
  };
  db.users.set(seller.id, seller);

  const buyer: CustomUser = {
    id: nextId('users'),
    phone: '09120000002',
    first_name: 'Ali',
    last_name: 'Rezaei',
    email: 'buyer@sanomarket.local',
    password_hash: buyerHash,
    is_seller: false,
    national_code: null,
    is_staff: false,
    is_active: true,
    date_joined: now,
    last_login: now,
    created_at: now,
    updated_at: now,
  };
  db.users.set(buyer.id, buyer);

  const sampleAddress: Address = {
    id: nextId('addresses'),
    custom_user: buyer.id,
    province: 'Tehran',
    city: 'Tehran',
    postal_code: '1234567890',
    address: 'Valiasr St, No. 42, Unit 5',
    created_at: now,
    updated_at: now,
  };
  db.addresses.set(sampleAddress.id, sampleAddress);

  const seedProducts: Array<{
    name: string;
    category: Product['category'];
    price: number;
    offer: number | null;
    inventory: number;
    sold_count: number;
    description: string;
    info: Array<{ title: string; text: string }>;
    images: Array<{ file: string; title: string }>;
    rating: number;
    comment?: { title: string; text: string };
  }> = [
    {
      name: 'Samsung Galaxy S25 Ultra',
      category: 'electronics',
      price: 89000000,
      offer: 10,
      inventory: 15,
      sold_count: 42,
      description: 'Flagship smartphone with titanium frame, AMOLED display, and pro-grade camera.',
      info: [
        { title: 'Display', text: '6.9-inch Dynamic AMOLED 2X' },
        { title: 'Storage', text: '256 GB' },
      ],
      images: [
        { file: '/media/None/s251.jpeg', title: 'Galaxy S25 Front' },
        { file: '/media/None/s252.jpeg', title: 'Galaxy S25 Back' },
      ],
      rating: 5,
      comment: { title: 'Excellent display', text: 'Very smooth screen and fast battery charging.' },
    },
    {
      name: 'iPhone 15',
      category: 'electronics',
      price: 58000000,
      offer: 5,
      inventory: 20,
      sold_count: 68,
      description: 'Apple iPhone 15 with Dynamic Island, 48MP main camera, and USB-C.',
      info: [
        { title: 'Chip', text: 'A16 Bionic' },
        { title: 'Storage', text: '128 GB' },
      ],
      images: [
        { file: '/media/None/151.jpeg', title: 'iPhone 15 Front' },
        { file: '/media/None/152.jpeg', title: 'iPhone 15 Back' },
      ],
      rating: 4,
      comment: { title: 'Great upgrade', text: 'Camera quality in low light is impressive.' },
    },
    {
      name: 'iPhone 11',
      category: 'electronics',
      price: 29500000,
      offer: 15,
      inventory: 12,
      sold_count: 95,
      description: 'Reliable dual-camera smartphone with Liquid Retina display and all-day battery.',
      info: [
        { title: 'Display', text: '6.1-inch Liquid Retina HD' },
        { title: 'Storage', text: '64 GB' },
      ],
      images: [
        { file: '/media/None/111.jpeg', title: 'iPhone 11 Front' },
        { file: '/media/None/112.jpeg', title: 'iPhone 11 Back' },
      ],
      rating: 4,
    },
    {
      name: 'Samsung Galaxy A51',
      category: 'electronics',
      price: 14500000,
      offer: null,
      inventory: 18,
      sold_count: 54,
      description: 'Mid-range smartphone featuring quad camera setup and Super AMOLED screen.',
      info: [
        { title: 'Battery', text: '4000 mAh' },
        { title: 'RAM', text: '6 GB' },
      ],
      images: [
        { file: '/media/None/a511.jpeg', title: 'Galaxy A51 Front' },
        { file: '/media/None/a512.jpeg', title: 'Galaxy A51 Back' },
      ],
      rating: 4,
    },
    {
      name: 'Ultrabook Laptop Pro 14',
      category: 'electronics',
      price: 62000000,
      offer: 12,
      inventory: 8,
      sold_count: 23,
      description: 'Lightweight aluminum laptop built for everyday productivity and multitasking.',
      info: [
        { title: 'RAM', text: '16 GB' },
        { title: 'SSD', text: '512 GB NVMe' },
      ],
      images: [
        { file: '/media/None/l1.jpeg', title: 'Laptop Pro View 1' },
        { file: '/media/None/l2.jpeg', title: 'Laptop Pro View 2' },
      ],
      rating: 5,
    },
    {
      name: 'Studio Laptop Air 15',
      category: 'electronics',
      price: 48500000,
      offer: 8,
      inventory: 10,
      sold_count: 31,
      description: 'Slim 15-inch notebook with vivid IPS panel and quiet thermal design.',
      info: [
        { title: 'Display', text: '15.6-inch FHD IPS' },
        { title: 'Weight', text: '1.5 kg' },
      ],
      images: [
        { file: '/media/None/l11.jpeg', title: 'Laptop Air View 1' },
        { file: '/media/None/l12.jpeg', title: 'Laptop Air View 2' },
      ],
      rating: 4,
    },
  ];

  for (const item of seedProducts) {
    const { offer, offer_price } = computeOfferPrice(item.price, item.offer);
    const product: Product = {
      id: nextId('products'),
      name: item.name,
      owner: seller.id,
      category: item.category,
      price: item.price,
      offer,
      offer_price,
      inventory: item.inventory,
      description: item.description,
      sold_count: item.sold_count,
      offer_start: null,
      offer_end: null,
      created_at: now,
      updated_at: now,
    };
    db.products.set(product.id, product);

    for (const info of item.info) {
      const pi: ProductInfo = {
        id: nextId('productInfo'),
        product: product.id,
        title: info.title,
        text: info.text,
        created_at: now,
        updated_at: now,
      };
      db.productInfo.set(pi.id, pi);
    }

    for (const img of item.images) {
      const im: ProductImage = {
        id: nextId('productImages'),
        product: product.id,
        image_file: img.file,
        title: img.title,
        description: null,
        created_at: now,
        updated_at: now,
      };
      db.productImages.set(im.id, im);
    }

    const rating: ProductRating = {
      id: nextId('productRatings'),
      product: product.id,
      user: buyer.id,
      stars: item.rating,
      created_at: now,
    };
    db.productRatings.set(rating.id, rating);

    if (item.comment) {
      const comment: Comment = {
        id: nextId('comments'),
        user: buyer.id,
        product: product.id,
        title: item.comment.title,
        text: item.comment.text,
        created_at: now,
        updated_at: now,
      };
      db.comments.set(comment.id, comment);
    }
  }
}

seed();
