import api from './client';
import {
  AuthResponse, ApiResponse, CustomersResponse, Customer,
  OrdersResponse, Order, ProductsResponse, NewOrderPayload, User,
} from '../types';

export const authService = {
  login:  (email: string, password: string) =>
    api.post<AuthResponse>('/api/auth/login', { email, password }),
  logout: () => api.post('/api/auth/logout'),
  me:     () => api.get<ApiResponse<{ user: User }>>('/api/auth/me'),
};

export const orderService = {
  getOrders: (params?: Record<string, unknown>) => {
    const qs = params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : '';
    return api.get<ApiResponse<OrdersResponse>>(`/api/orders${qs}`);
  },
  getOrder:    (id: string)               => api.get<ApiResponse<Order>>(`/api/orders/${id}`),
  createOrder: (payload: NewOrderPayload) => api.post<ApiResponse<Order>>('/api/orders', payload),
  getStats:    ()                         => api.get('/api/orders/stats'),
};

export const customerService = {
  getCustomers: (params?: Record<string, unknown>) => {
    const qs = params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : '';
    return api.get<ApiResponse<CustomersResponse>>(`/api/customers${qs}`);
  },
  searchCustomers: (q: string) =>
    api.get<ApiResponse<CustomersResponse>>(`/api/customers/search?q=${encodeURIComponent(q)}`),
  createCustomer: (data: Partial<Customer>) =>
    api.post<ApiResponse<{ customer: Customer }>>('/api/customers', data),
  autocompleteAddress: (input: string) =>
    api.get<ApiResponse<{ suggestions: AddressSuggestion[] }>>(`/api/customers/address/autocomplete?input=${encodeURIComponent(input)}`),
  getAddressDetails: (placeId: string, coords?: string) => {
    const qs = coords ? `?place_id=${placeId}&coordinates=${coords}` : `?place_id=${placeId}`;
    return api.get<ApiResponse<{ address: AddressDetail }>>(`/api/customers/address/details${qs}`);
  },
};

export const inventoryService = {
  searchProducts: (q: string) =>
    api.get<ApiResponse<ProductsResponse>>(`/api/inventory/products/search?q=${encodeURIComponent(q)}`),
  getProducts: (params?: Record<string, unknown>) => {
    const qs = params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : '';
    return api.get<ApiResponse<ProductsResponse>>(`/api/inventory/products${qs}`);
  },
};

// Types locales para address
export interface AddressSuggestion {
  place_id:       string;
  description:    string;
  main_text:      string;
  secondary_text: string;
  provider:       'google' | 'nominatim';
  coordinates?:   [number, number];
}

export interface AddressDetail {
  formatted_address: string;
  street:            string;
  street_number:     string;
  city:              string;
  province:          string;
  postal_code:       string;
  latitude:          number;
  longitude:         number;
}