import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";

export const BACKEND = process.env.REACT_APP_BACKEND_URL;
export const api = axios.create({ baseURL: `${BACKEND}/api`, withCredentials: true });

export const fileUrl = (u) => (u && u.startsWith("/api") ? `${BACKEND}${u}` : u);

export const errMsg = (e) => {
  const d = e?.response?.data?.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg).join(", ");
  return d || "Algo deu errado. Tente novamente.";
};

export function useApi(path, params) {
  return useQuery({
    queryKey: [path, params || {}],
    queryFn: async () => (await api.get(path, { params })).data,
    enabled: !!path,
  });
}

export function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}
