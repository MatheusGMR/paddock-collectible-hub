import { useState, useEffect, useCallback } from "react";
import { Heart, Send } from "lucide-react";
import { PaddockLogo } from "@/components/icons/PaddockLogo";
import { MessagesSheet } from "@/components/messages/MessagesSheet";
import { getTotalUnreadCount, subscribeToConversationUpdates } from "@/lib/api/messages";
import { useAuth } from "@/contexts/AuthContext";
import { AppHeader } from "@/components/layout/AppHeader";
import { SocialIconButton } from "@/components/ui/social-icon-button";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

export const FeedHeader = () => {
  const { user } = useAuth();
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadUnreadCount = useCallback(async () => {
    if (!user) return;
    const count = await getTotalUnreadCount();
    setUnreadCount(count);
  }, [user]);

  useEffect(() => {
    if (!user) return;

    loadUnreadCount();

    // Subscribe to message updates for badge
    const unsubscribe = subscribeToConversationUpdates(() => {
      loadUnreadCount();
    });

    return unsubscribe;
  }, [user, loadUnreadCount]);

  const handleMessagesOpen = (open: boolean) => {
    setMessagesOpen(open);
    // Refresh unread count when closing messages sheet
    if (!open) {
      loadUnreadCount();
    }
  };

  return (
    <>
      <AppHeader centered title={<PaddockLogo variant="wordmark" size={30} />} leading={
          <Button asChild variant="socialIcon" size="icon" title="Notificações">
            <Link to="/notifications" aria-label="Notificações"><Heart strokeWidth={1.8} /></Link>
          </Button>
        } actions={<>
          <SocialIconButton
            onClick={() => setMessagesOpen(true)}
            className="relative"
            label="Mensagens"
          >
            <Send strokeWidth={1.8} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-destructive border-2 border-background" />
            )}
          </SocialIconButton>
      </>} />

      <MessagesSheet
        open={messagesOpen}
        onOpenChange={handleMessagesOpen}
      />
    </>
  );
};
