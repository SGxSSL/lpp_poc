import { request } from "./api";

export function getOfficers() {
  return request("/officers/", "load the officers");
}
