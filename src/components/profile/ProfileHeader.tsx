import { useState, useEffect, useCallback } from "react";
import { Menu, Search, QrCode, Send, Info } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { UserSearchSheet } from "@/components/social/UserSearchSheet";
import { QRCodeSheet } from "@/components/social/QRCodeSheet";
import { QRScannerSheet } from "@/components/social/QRScannerSheet";
import { MessagesSheet } from "@/components/messages/MessagesSheet";
import { getTotalUnreadCount, subscribeToConversationUpdates } from "@/lib/api/messages";
import { getCollectionTotalValue } from "@/lib/database";
import { formatBRL } from "@/lib/priceIndex";
import { cn } from "@/lib/utils";
import { AppHeader } from "@/components/layout/AppHeader";
import { SocialIconButton } from "@/components/ui/social-icon-button";
interface ProfileHeaderProps {
  user: {
    username: string;
    avatar: string;
    bio: string;
    city?: string | null;
    phone?: string | null;
    followers: number;
    following: number;
    collection: number;
    averageIndex?: number | null;
  };
  onEditProfile?: () => void;
  onSettings?: () => void;
}

export const ProfileHeader = ({ user, onEditProfile, onSettings }: ProfileHeaderProps) => {
  const { t } = useLanguage();
  const { user: authUser } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [qrCodeOpen, setQrCodeOpen] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [collectionValue, setCollectionValue] = useState<{ min: number; max: number } | null>(null);

  const loadUnreadCount = useCallback(async () => {
    if (!authUser) return;
    const count = await getTotalUnreadCount();
    setUnreadCount(count);
  }, [authUser]);

  useEffect(() => {
    if (!authUser) return;

    loadUnreadCount();

    const unsubscribe = subscribeToConversationUpdates(() => {
      loadUnreadCount();
    });

    return unsubscribe;
  }, [authUser, loadUnreadCount]);

  // Load collection total value
  useEffect(() => {
    if (!authUser) return;
    getCollectionTotalValue(authUser.id)
      .then(setCollectionValue)
      .catch(() => {});
  }, [authUser, user.collection]);

  const handleMessagesOpen = (open: boolean) => {
    setMessagesOpen(open);
    if (!open) {
      loadUnreadCount();
    }
  };
  return (
    <>
      <AppHeader title={<h1>{user.username}</h1>} actions={<>
            <SocialIconButton
              onClick={() => setMessagesOpen(true)}
              className="relative"
              label="Mensagens"
            >
              <Send strokeWidth={1.8} />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-destructive border-2 border-background" />
              )}
            </SocialIconButton>
            <SocialIconButton
              onClick={() => setSearchOpen(true)}
              label={t.social.searchUsers}
            >
              <Search strokeWidth={1.8} />
            </SocialIconButton>
            <SocialIconButton
              onClick={() => setQrCodeOpen(true)}
              label={t.social.myQRCode}
            >
              <QrCode strokeWidth={1.8} />
            </SocialIconButton>
            <SocialIconButton
              onClick={onSettings}
              label="Configurações"
            >
              <Menu strokeWidth={1.8} />
            </SocialIconButton>
      </>} />

      <div className="border-b border-border bg-background">

        {/* Profile Info */}
        <div className="px-4 pb-6 pt-6">
          <div className="flex items-start gap-4">
            {/* Avatar with username below */}
            <div className="flex w-20 shrink-0 flex-col items-center">
              <Avatar className="h-20 w-20 ring-1 ring-border ring-offset-4 ring-offset-background">
                <AvatarImage src={user.avatar} alt={user.username} />
                <AvatarFallback className="bg-muted text-2xl font-semibold">
                  {user.username[0].toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <p className="mt-2 w-full truncate text-center text-sm font-semibold text-foreground">
                {user.username}
              </p>
            </div>

            {/* Stats */}
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-2 gap-y-3 pt-1 sm:grid-cols-4 sm:pt-4">
              <StatItem value={user.collection} label={t.profile.items} />
              <StatItem 
                value={user.averageIndex ?? 0} 
                label={t.profile.rarity} 
                highlight={user.averageIndex != null}
              />
              <StatItem value={user.followers} label={t.profile.followers} />
              <StatItem value={user.following} label={t.profile.following} />
            </div>
          </div>

          {/* Bio & Location */}
          <div className="mt-4 space-y-1">
            <p className="text-sm text-foreground/90 leading-relaxed">
              {user.bio}
            </p>
            {user.city && (
              <p className="text-xs text-muted-foreground">📍 {user.city}</p>
            )}
            {collectionValue && collectionValue.max > 0 && (
              <div className="flex items-center gap-1.5 mt-1">
                <p className="text-xs font-medium text-primary">
                  💰 Coleção estimada: {formatBRL(collectionValue.min)} – {formatBRL(collectionValue.max)}
                </p>
                <CollectionValueInfoButton />
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Search Sheet */}
      <UserSearchSheet
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onScanQR={() => {
          setSearchOpen(false);
          setQrScannerOpen(true);
        }}
      />

      {/* QR Code Sheet */}
      <QRCodeSheet
        open={qrCodeOpen}
        onOpenChange={setQrCodeOpen}
      />

      {/* QR Scanner Sheet */}
      <QRScannerSheet
        open={qrScannerOpen}
        onOpenChange={setQrScannerOpen}
      />

      {/* Messages Sheet */}
      <MessagesSheet
        open={messagesOpen}
        onOpenChange={handleMessagesOpen}
      />
    </>
  );
};

const CollectionValueInfoButton = () => {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setShowTooltip(!showTooltip)}
        className="p-0.5 text-muted-foreground hover:text-primary transition-colors"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      <AnimatePresence>
        {showTooltip && (
          <>
            <div className="fixed inset-0 z-50" onClick={() => setShowTooltip(false)} />
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className="absolute left-0 bottom-full mb-2 z-50 w-56 rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-md"
            >
              <p className="font-medium mb-1">Visibilidade do valor</p>
              <p className="text-muted-foreground leading-relaxed">
                Você pode ocultar o valor estimado da coleção para visitantes do seu perfil nas configurações de edição de perfil.
              </p>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

const StatItem = ({ value, label, highlight }: { value: number; label: string; highlight?: boolean }) => (
  <div className="text-center">
    <p className={cn("text-lg font-semibold", highlight && "text-primary")}>
      {value.toLocaleString()}
    </p>
    <p className="text-xs text-foreground-secondary">{label}</p>
  </div>
);
