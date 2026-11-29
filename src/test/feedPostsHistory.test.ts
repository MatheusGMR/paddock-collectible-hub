import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabase } from "@/integrations/supabase/client";
import { fetchPostsPage } from "@/hooks/useFeedPosts";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: vi.fn() },
}));

describe("feed post history", () => {
  beforeEach(() => vi.clearAllMocks());

  it("requests older pages without restricting posts to the last three days", async () => {
    const query = {
      select: vi.fn(),
      order: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    query.select.mockReturnValue(query);
    query.order.mockReturnValue(query);
    vi.mocked(supabase.from).mockReturnValue(query as never);

    const result = await fetchPostsPage(2, []);

    expect(supabase.from).toHaveBeenCalledWith("posts");
    expect(query.range).toHaveBeenCalledWith(20, 29);
    expect(result).toEqual({ posts: [], nextPage: undefined });
  });
});
