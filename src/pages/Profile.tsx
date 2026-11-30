import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { ProfileTabs } from "@/components/profile/ProfileTabs";
import { PostGrid } from "@/components/profile/PostGrid";
import { CollectionList } from "@/components/profile/CollectionList";
import { IndexRanking } from "@/components/index/IndexRanking";
import { EditProfileSheet, ProfileData } from "@/components/profile/EditProfileSheet";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useScreenTips } from "@/hooks/useScreenTips";
import { getProfile, getCollectionWithIndex, getFollowCounts, getCollectionCount, updateProfile, deleteFromCollection } from "@/lib/database";
import { Button } from "@/components/ui/button";
import { Loader2, Package } from "lucide-react";

const ProfilePage = () => {
  // Trigger guided tips for profile screen
  useScreenTips("profile", 600);
  const [activeTab, setActiveTab] = useState<"posts" | "collection" | "index">("posts");
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  
  const { user, signOut } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const profileKey = ["own-profile", user?.id];

  const { data, isPending: loading } = useQuery({
    queryKey: profileKey,
    enabled: !!user,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!user) throw new Error("Sessão indisponível");
      const [profileData, collectionData, followCounts, collectionCount] = await Promise.all([
        getProfile(user.id),
        getCollectionWithIndex(user.id),
        getFollowCounts(user.id),
        getCollectionCount(user.id),
      ]);
      return { profile: profileData, collection: collectionData, stats: {
        followers: followCounts.followers,
        following: followCounts.following,
        collection: collectionCount,
      } };
    },
  });
  const profile = data?.profile ?? null;
  const collection = data?.collection ?? [];
  const stats = data?.stats ?? { followers: 0, following: 0, collection: 0 };
  const loadProfile = () => { void queryClient.invalidateQueries({ queryKey: profileKey }); };

  const handleSignOut = async () => {
    await signOut();
    queryClient.clear();
    navigate("/auth");
  };

  const handleSaveProfile = async (updates: Partial<ProfileData>) => {
    if (!user) return;
    
    await updateProfile(user.id, updates);
    
    await queryClient.invalidateQueries({ queryKey: profileKey });
  };

  if (!user) {
    return null;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    );
  }

  // Calculate average rarity index
  const averageIndex = collection.length > 0
    ? Math.round(
        collection
          .filter(item => item.item?.price_index != null)
          .reduce((sum, item) => sum + (item.item?.price_index || 0), 0) /
        collection.filter(item => item.item?.price_index != null).length
      ) || null
    : null;

  const userData = {
    username: profile?.username || t.profile.defaultUser,
    avatar: profile?.avatar_url || "",
    bio: profile?.bio || t.profile.defaultBio,
    city: profile?.city,
    phone: profile?.phone,
    followers: stats.followers,
    following: stats.following,
    collection: stats.collection,
    averageIndex,
  };

  // Sort collection: pinned first (by pinned_at desc), then by rarity (highest first)
  const sortedCollection = [...collection].sort((a, b) => {
    // Pinned items first
    if (a.is_pinned && !b.is_pinned) return -1;
    if (!a.is_pinned && b.is_pinned) return 1;
    
    // If both pinned, sort by pinned_at (most recent first)
    if (a.is_pinned && b.is_pinned) {
      return new Date(b.pinned_at || 0).getTime() - new Date(a.pinned_at || 0).getTime();
    }
    
    // Otherwise sort by rarity (highest first)
    const aIndex = a.item?.price_index || 0;
    const bIndex = b.item?.price_index || 0;
    return bIndex - aIndex;
  });

  // Transform collection items to grid format
  const gridPosts = sortedCollection.map((item) => ({
    id: item.id,
    image: item.image_url || "",
    priceIndex: item.item?.price_index || null,
    rarityTier: item.item?.rarity_tier || null,
    isPinned: item.is_pinned || false,
  }));

  return (
    <div className="min-h-screen pb-20">
      <ProfileHeader 
        user={userData} 
        onEditProfile={() => setEditSheetOpen(true)}
        onSettings={() => setEditSheetOpen(true)}
      />
      
      <div className="px-4 py-2"><Button variant="ghost" onClick={() => navigate("/purchases")} className="gap-2"><Package className="h-4 w-4" />Minhas compras</Button></div>
      <ProfileTabs activeTab={activeTab} onTabChange={setActiveTab} />

      {activeTab === "posts" ? (
        gridPosts.length > 0 ? (
          <PostGrid 
            posts={gridPosts} 
            collectionItems={sortedCollection} 
            onPinToggle={loadProfile}
            onPhotoUpdated={loadProfile}
            onDelete={async (id) => {
              await deleteFromCollection(id);
              loadProfile();
            }}
          />
        ) : (
          <div className="p-8 text-center text-foreground-secondary">
            <p>{t.profile.noPostsYet}</p>
            <p className="text-sm mt-1">{t.profile.scanItemsToAdd}</p>
          </div>
        )
      ) : activeTab === "collection" ? (
        collection.length > 0 ? (
          <CollectionList items={collection} onItemDeleted={loadProfile} onPhotoUpdated={loadProfile} />
        ) : (
          <div className="p-8 text-center text-foreground-secondary">
            <p>{t.profile.emptyCollection}</p>
            <p className="text-sm mt-1">{t.profile.useScannerToAdd}</p>
          </div>
        )
      ) : (
        <IndexRanking items={collection} loading={false} />
      )}

      {/* Edit Profile Sheet */}
      {profile && (
        <EditProfileSheet
          open={editSheetOpen}
          onOpenChange={setEditSheetOpen}
          profile={{
            username: profile.username,
            bio: profile.bio,
            avatar_url: profile.avatar_url,
            city: profile.city,
            phone: profile.phone,
            show_collection_value: profile.show_collection_value ?? true,
          }}
          userId={user.id}
          onSave={handleSaveProfile}
          onSignOut={handleSignOut}
          isSeller={profile.is_seller}
        />
      )}
    </div>
  );
};

export default ProfilePage;
