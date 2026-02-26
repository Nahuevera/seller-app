export type UserRole = 'ADMIN' | 'SELLER' | 'FACTORY' | 'LOGISTICS';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  first_name?: string;
  last_name?: string;
  phone?: string;
  active?: boolean;
  last_login?: string;
}

export interface AuthResponse {
  success: boolean;
  data: {
    user: User;
    accessToken: string;
    refreshToken: string;
  };
  error?: ApiError;
}

export interface ApiError {
  code: string;
  message: string;
  details?: { field: string; message: string }[];
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: ApiError;
  message?: string;
}

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  created_at?: string;
}

export interface CustomersResponse {
  customers: Customer[];
  total?: number;
}

export type PaymentMethod = 'EFECTIVO' | 'CHEQUE' | 'TRANSFERENCIA';

export type OrderStatus =
  | 'PENDIENTE'
  | 'APROBADO'
  | 'RECHAZADO'
  | 'PRODUCCION'
  | 'LISTA'
  | 'ENVIADO'
  | 'ENTREGADO'
  | 'CANCELADO';

export interface OrderItem {
  id?: string;
  product_id: string;
  product_name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  seller_email?: string;
  status: OrderStatus;
  payment_method?: PaymentMethod;
  subtotal: number;
  total: number;
  notes?: string;
  rejection_reason?: string;
  items?: OrderItem[];
  created_at: string;
  updated_at?: string;
}

export interface OrdersResponse {
  orders: Order[];
  total?: number;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock?: number;
  category?: string;
}

export interface ProductsResponse {
  products: Product[];
  total?: number;
}

export interface NewOrderPayload {
  customer_id: string;
  payment_method: PaymentMethod;
  items: {
    product_id: string;
    quantity: number;
    unit_price: number;
  }[];
  notes?: string;
}