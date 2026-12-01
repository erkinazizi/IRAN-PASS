import type { Agency } from "@iran-pass/shared";
import { useOutletContext } from "react-router";

import { privateRequest, usePrivateData } from "./private-api";

export function agencyRequest<T>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: object | File,
): Promise<T> {
  return privateRequest<T>(method, `/api/agency${path}`, body);
}

export function useAgencyData<T>(path: string) {
  return usePrivateData<T>(`/api/agency${path}`);
}

export interface AgencyContext {
  agency: Agency;
  /** Loads the agency again. Shows the login form if the session has ended. */
  reload: () => Promise<void>;
}

/** For pages inside the agency layout. */
export function useAgency(): AgencyContext {
  return useOutletContext<AgencyContext>();
}
