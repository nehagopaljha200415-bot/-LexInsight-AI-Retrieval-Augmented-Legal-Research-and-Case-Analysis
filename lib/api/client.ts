// API abstraction layer.
//
const configuredApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim()
export const API_BASE_URL = configuredApiBaseUrl || "http://localhost:8000"

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
    this.name = "ApiError"
  }
}

/** Sends typed frontend requests to the FastAPI service. */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: isFormData ? { ...init?.headers } : { "Content-Type": "application/json", ...init?.headers },
    ...init,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const message = typeof body?.detail === "string" ? body.detail : `Request to ${path} failed (${res.status})`
    throw new ApiError(message, res.status)
  }
  return (await res.json()) as T
}
