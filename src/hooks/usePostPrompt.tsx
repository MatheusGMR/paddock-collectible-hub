import { useCallback, useState } from "react";
import { CreatePostDialog } from "@/components/posts/CreatePostDialog";

/** What the collector answered: a post (with an optional caption) or no post. */
export type PostDecision = { caption?: string } | null;

interface Prompt {
  image?: string;
  title?: string;
  resolve: (decision: PostDecision) => void;
}

/**
 * Asks, for each car just added, whether to share it — one preview at a time.
 * The answer arrives as a promise so the caller can publish once the car is saved.
 */
export function usePostPrompt() {
  const [queue, setQueue] = useState<Prompt[]>([]);
  const current = queue[0];

  const askToPost = useCallback((image: string | undefined, title?: string) =>
    new Promise<PostDecision>((resolve) => {
      if (!image) return resolve(null);
      setQueue(previous => [...previous, { image, title, resolve }]);
    }), []);

  const answer = (decision: PostDecision) => {
    if (!current) return;
    current.resolve(decision);
    setQueue(previous => previous.filter(prompt => prompt !== current));
  };

  const postPrompt = current ? (
    <CreatePostDialog
      open
      onOpenChange={() => {}}
      imageBase64={current.image}
      itemTitle={current.title}
      onPublish={(caption) => answer({ caption })}
      onDecline={() => answer(null)}
    />
  ) : null;

  return { askToPost, postPrompt };
}
