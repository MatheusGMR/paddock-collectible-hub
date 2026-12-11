import { useState, useEffect, useCallback } from "react";
import { Send, Loader2, Bell, ShoppingBag } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useScreenTips } from "@/hooks/useScreenTips";
import { MessagesSheet } from "@/components/messages/MessagesSheet";
import { useAuth } from "@/contexts/AuthContext";
import { 
  getNotifications, 
  markNotificationsAsRead, 
  subscribeToNotifications,
  Notification 
} from "@/lib/api/notifications";
import { 
  getTotalUnreadCount, 
  subscribeToConversationUpdates 
} from "@/lib/api/messages";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { AppHeader } from "@/components/layout/AppHeader";
import { SocialIconButton } from "@/components/ui/social-icon-button";
import { Button } from "@/components/ui/button";

const getNotificationMessage = (notification: Notification): string => {
  switch (notification.type) {
    case "like":
      return "curtiu sua publicação";
    case "comment":
      return "comentou na sua publicação";
    case "follow":
      return "começou a seguir você";
    case "mention":
      return "mencionou você em uma publicação";
    case "push":
      return notification.message || "Nova notificação";
    default:
      return "interagiu com você";
  }
};

const Notifications = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  
  // Trigger guided tips for notifications screen
  useScreenTips("notifications", 600);

  const loadUnreadCount = useCallback(async () => {
    const count = await getTotalUnreadCount();
    setUnreadMessagesCount(count);
  }, []);

  useEffect(() => {
    if (user) {
      loadNotifications();
      loadUnreadCount();
      markNotificationsAsRead();

      // Subscribe to new notifications
      const unsubNotifications = subscribeToNotifications(user.id, (newNotif) => {
        setNotifications((prev) => [newNotif, ...prev]);
      });

      // Subscribe to message updates for badge
      const unsubMessages = subscribeToConversationUpdates(() => {
        loadUnreadCount();
      });

      return () => {
        unsubNotifications();
        unsubMessages();
      };
    }
  }, [user, loadUnreadCount]);

  const loadNotifications = async () => {
    try {
      const data = await getNotifications();
      setNotifications(data);
    } catch (error) {
      console.error("Error loading notifications:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    if (notification.sale_id) { navigate(`/purchases?sale=${notification.sale_id}`); return; }
    if (notification.type === "listing_photo" && notification.listing_id) {
      navigate(`/?listing=${notification.listing_id}`);
      return;
    }
    if (notification.actor_id) {
      navigate(`/user/${notification.actor_id}`);
    }
  };

  const handleMessagesOpen = (open: boolean) => {
    setMessagesOpen(open);
    // Refresh unread count when closing messages sheet
    if (!open) {
      loadUnreadCount();
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <AppHeader title={<h1>{t.notifications.title}</h1>} actions={
          <SocialIconButton
            onClick={() => setMessagesOpen(true)}
            className="relative"
            label="Mensagens"
          >
            <Send strokeWidth={1.8} />
            {unreadMessagesCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-destructive border-2 border-background" />
            )}
          </SocialIconButton>
      } />

      {/* Notification List */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
            <Bell className="h-8 w-8 text-muted-foreground" />
          </div>
          <p className="text-lg font-medium text-foreground">
            Nenhuma notificação ainda
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            Quando alguém curtir ou comentar seus posts, você verá aqui
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {notifications.map((notification) => (
            <Button variant="ghost"
              key={notification.id}
              onClick={() => handleNotificationClick(notification)}
              className={cn(
                "flex h-auto min-h-20 w-full items-center justify-start gap-3 whitespace-normal rounded-none px-4 py-3 text-left font-normal hover:bg-muted/50 hover:text-foreground active:scale-100",
                !notification.is_read && "bg-primary/5"
              )}
            >
              {/* Avatar / Icon */}
              {notification.type === "listing_photo" ? (
                <div className="h-11 w-11 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <ShoppingBag className="h-5 w-5 text-primary" />
                </div>
              ) : notification.type === "push" ? (
                <div className="h-11 w-11 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Bell className="h-5 w-5 text-primary" />
                </div>
              ) : (
                <Avatar className="h-11 w-11">
                  <AvatarImage 
                    src={notification.actor?.avatar_url || undefined} 
                    alt={notification.actor?.username} 
                  />
                  <AvatarFallback className="bg-muted">
                    {notification.actor?.username?.[0]?.toUpperCase() || "U"}
                  </AvatarFallback>
                </Avatar>
              )}

              {/* Content */}
              <div className="flex-1 text-left min-w-0">
                {notification.type === "push" || notification.type === "listing_photo" ? (
                  <p className="text-sm text-foreground/90">
                    {notification.message || "Nova notificação"}
                  </p>
                ) : (
                  <p className="text-sm">
                    <span className="font-semibold">
                      {notification.actor?.username || "Usuário"}
                    </span>{" "}
                    <span className="text-foreground/80">
                      {getNotificationMessage(notification)}
                    </span>
                  </p>
                )}
                <p className="text-xs text-foreground-secondary mt-0.5">
                  {formatDistanceToNow(new Date(notification.created_at), {
                    addSuffix: true,
                    locale: ptBR,
                  })}
                </p>
              </div>

              {/* Post Thumbnail */}
              {notification.post && (
                <div className="h-11 w-11 rounded-md bg-muted overflow-hidden flex-shrink-0">
                  <img loading="lazy" decoding="async" 
                    src={notification.post.image_url} 
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {notification.listing?.image_url && (
                <div className="h-11 w-11 rounded-md bg-muted overflow-hidden flex-shrink-0">
                  <img loading="lazy" decoding="async" src={notification.listing.image_url} alt="" className="w-full h-full object-contain" />
                </div>
              )}

              {/* Unread dot for push */}
              {!notification.is_read && (notification.type === "push" || notification.type === "listing_photo") && (
                <div className="w-2.5 h-2.5 rounded-full bg-primary flex-shrink-0" />
              )}
            </Button>
          ))}
        </div>
      )}

      {/* Messages Sheet */}
      <MessagesSheet
        open={messagesOpen}
        onOpenChange={handleMessagesOpen}
      />
    </div>
  );
};

export default Notifications;
