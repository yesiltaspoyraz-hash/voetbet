import { QueryClient } from "@tanstack/react-query";

async function handleResponse(response: Response) {
  if (response.status === 401) {
    // Clear auth on 401
    localStorage.removeItem("auth_user");
    localStorage.removeItem("auth_token");
    // Don't redirect - just let the auth context handle it
  }

  if (!response.ok) {
    let errorMessage = `Request failed: ${response.statusText}`;
    try {
      const errorData = await response.json();
      errorMessage = errorData.message || errorMessage;
    } catch {
      // Could not parse error as JSON
    }
    throw new Error(errorMessage);
  }

  const contentType = response.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    return response.json();
  }
  return response.text();
}

function getAuthHeaders() {
  const token = localStorage.getItem("auth_token");
  if (token) {
    return { Authorization: `Bearer ${token}` } as Record<string, string>;
  }
  return {} as Record<string, string>;
}

export async function apiRequest<T = any>(
  method: string,
  url: string,
  data?: any
): Promise<T> {
  const headers: Record<string, string> = Object.assign({ "Content-Type": "application/json" }, getAuthHeaders());

  const response = await fetch(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
  });

  return handleResponse(response);
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: async ({ queryKey }) => {
        // Handle array query keys properly
        // For ["/api/markets", id, "odds"], construct /api/markets/:id/odds
        let url: string;
        
        if (Array.isArray(queryKey) && queryKey.length > 1) {
          // Join array elements to form URL
          url = queryKey.join("/");
        } else {
          url = queryKey[0] as string;
        }

        const headers: Record<string, string> = Object.assign({}, getAuthHeaders());

        const response = await fetch(url, {
          headers,
        });

        return handleResponse(response);
      },
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 30000,
    },
    mutations: {
      retry: false,
    },
  },
});
