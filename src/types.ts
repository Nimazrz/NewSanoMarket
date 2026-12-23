export interface CustomUser {
  id: number;
  phone: string;
  first_name: string;
  last_name: string;
  email: string | null;
  password_hash: string;
  is_seller: boolean;
  national_code: string | null;
  is_staff: boolean;
  is_active: boolean;
  date_joined: string;
  last_login: string;
  created_at: string;
  updated_at: string;
}

export interface Address {
  id: number;
  custom_user: number;
  province: string;
  city: string;
  postal_code: string;
  address: string;
  created_at: string;
  updated_at: string;
}

export type ProductCategoryKey =
  | 'electronics'
  | 'clothing'
  | 'books'
  | 'home_appliances'
  | 'beauty'
  | 'toys'
  | 'sports'
  | 'food'
  | 'automotive'
  | 'jewelry'
  | 'furniture'
  | 'medical'
  | 'music'
  | 'others';

export interface CategoryChoice {
  key: ProductCategoryKey;
  label: string;
}

export interface ProductInfo {
  id: number;
  product: number;
  title: string | null;
  text: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductImage {
  id: number;
  product: number;
  image_file: string;
  title: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductRating {
  id: number;
  product: number;
  user: number;
  stars: number;
  created_at: string;
}

export interface Comment {
  id: number;
  user: number;
  product: number;
  title: string;
  text: string;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: number;
  name: string;
  owner: number;
  category: ProductCategoryKey;
  price: number;
  offer: number | null;
  offer_price: number | null;
  inventory: number;
  description: string | null;
  sold_count: number;
  offer_start: string | null;
  offer_end: string | null;
  created_at: string;
  updated_at: string;
}

export type OrderStatus =
  | 'awaiting_payment'
  | 'paid'
  | 'shipping'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export interface OrderItem {
  id: number;
  order: number;
  product: number;
  price: number;
  quantity: number;
}

export interface Order {
  id: number;
  buyer: number | null;
  address: number | null;
  first_name: string;
  last_name: string;
  phone: string;
  created: string;
  updated: string;
  status: OrderStatus;
  total_price: number;
}

export interface CartSessionEntry {
  quantity: number;
  price: number;
}

export type CartMap = Record<string, CartSessionEntry>;

export interface PaymentSession {
  authority: string;
  order_id: number;
  amount: number;
  user_id: number;
  created_at: string;
}

declare module 'express-session' {
  interface SessionData {
    cart?: CartMap;
    userId?: number;
  }
}

declare global {
  namespace Express {
    interface Request {
      user?: CustomUser;
    }
  }
}
