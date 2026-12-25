const BASE = import.meta.env.VITE_API_BASE || "";

export class ApiError extends Error {
  constructor(status, message, fieldErrors = null, code = null) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors || {};
    this.code = code;
  }
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error || `Request failed (${res.status}).`,
      data?.fieldErrors || null,
      data?.code || null,
    );
  }
  return data;
}

export const api = {
  getMenu(date) {
    const q = date ? `?date=${encodeURIComponent(date)}` : "";
    return request(`/api/menu${q}`);
  },
  createOrder(payload) {
    return request("/api/orders", { method: "POST", body: JSON.stringify(payload) });
  },
  getOrder(code, token, phone) {
    const params = new URLSearchParams();
    if (token) params.set("token", token);
    if (phone) params.set("phone", phone);
    return request(`/api/orders/${encodeURIComponent(code)}?${params.toString()}`);
  },
  lookupOrder(code, phone) {
    return request("/api/orders/lookup", {
      method: "POST",
      body: JSON.stringify({ code, phone }),
    });
  },
  updateOrder(code, payload) {
    return request(`/api/orders/${encodeURIComponent(code)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  cancelOrder(code, payload) {
    return request(`/api/orders/${encodeURIComponent(code)}/cancel`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  restoreOrder(code, payload) {
    return request(`/api/orders/${encodeURIComponent(code)}/restore`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  admin: {
    me: () => request("/api/admin/me"),
    login: (email, password) =>
      request("/api/admin/login", { method: "POST", body: JSON.stringify({ email, password }) }),
    logout: () => request("/api/admin/logout", { method: "POST" }),
    overview: (date) =>
      request(`/api/admin/overview${date ? `?date=${encodeURIComponent(date)}` : ""}`),
    setOrderStatus: (code, status) =>
      request(`/api/admin/orders/${encodeURIComponent(code)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    updateInventory: (payload) =>
      request("/api/admin/inventory", { method: "PATCH", body: JSON.stringify(payload) }),
    updateSlot: (payload) =>
      request("/api/admin/slots", { method: "PATCH", body: JSON.stringify(payload) }),
    toggleTableBlock: (payload) =>
      request("/api/admin/tables/block", { method: "PATCH", body: JSON.stringify(payload) }),
    updateProduct: (id, payload) =>
      request(`/api/admin/products/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    updateSettings: (payload) =>
      request("/api/admin/settings", { method: "PATCH", body: JSON.stringify(payload) }),
  },
};
