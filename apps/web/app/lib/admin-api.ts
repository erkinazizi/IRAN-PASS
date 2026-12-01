import { privateRequest, usePrivateData } from "./private-api";

export function adminRequest<T>(
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: object,
): Promise<T> {
  return privateRequest<T>(method, `/api/admin${path}`, body);
}

export function useAdminData<T>(path: string) {
  return usePrivateData<T>(`/api/admin${path}`);
}
