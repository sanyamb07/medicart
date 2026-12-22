import { useQuery } from "@tanstack/react-query";
import { api, type Envelope } from "./api";
import { BRAND_NAME } from "./brand";

/** The AI helper's name on this site: "OneTrueDose AI", "MediCart AI". */
export const AI_NAME = `${BRAND_NAME} AI`;

/** What the API's AI helper can do: enabled (AI_HELPER_ENABLED) and photos (AI_DRIVER=anthropic). */
export function useAiStatus() {
  const { data } = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => api.get<Envelope<{ enabled: boolean; photos?: boolean }>>("/api/v1/ai/status"),
    staleTime: 10 * 60_000,
    retry: false,
  });
  return { enabled: !!data?.data.enabled, photos: !!data?.data.photos };
}

/** Whether to show the AI helper link. */
export const useAiEnabled = () => useAiStatus().enabled;
