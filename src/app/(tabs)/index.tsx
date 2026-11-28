import { HOME_BALANCE, HOME_SUBSCRIPTIONS, UPCOMING_SUBSCRIPTIONS } from "@/constants/data";
import "@/global.css";
import { FlatList, Image, Text, View } from "react-native";

import ListHeading from "@/components/ListHeading";
import SubscriptionCard from "@/components/SubscriptionCard";
import UpcomingSubscriptionCard from "@/components/UpcomingSubscriptionCard";
import { icons } from "@/constants/icons";
import { posthog } from "@/lib/posthog";
import { formatCurrency } from "@/lib/utils";
import { useUser } from "@clerk/expo";
import dayjs from "dayjs";
import { styled } from "nativewind";
import { useState } from "react";
import { SafeAreaView as RNSafeAreaView } from "react-native-safe-area-context";
const SafeAreaView = styled(RNSafeAreaView);

export default function App() {

  const { user } = useUser();
  const displayName = user?.fullName || user?.primaryEmailAddress?.emailAddress || 'Your account';
  const initials = displayName.slice(0, 1).toUpperCase();
  const [expandedSubscriptionId, setExpandedSubscriptionId] = useState<string | null>(null);

  const handleSubscriptionPress = (subscription: Subscription) => {
    const isExpanded = expandedSubscriptionId !== subscription.id;
    setExpandedSubscriptionId(isExpanded ? subscription.id : null);
    posthog?.capture('subscription_details_toggled', {
      is_expanded: isExpanded,
      ...(subscription.category ? { subscription_category: subscription.category } : {}),
      ...(subscription.status ? { subscription_status: subscription.status } : {}),
      billing_interval: subscription.billing,
    });
    posthog?.logger.info('subscription details toggled', {
      is_expanded: isExpanded,
      ...(subscription.category ? { subscription_category: subscription.category } : {}),
      ...(subscription.status ? { subscription_status: subscription.status } : {}),
      billing_interval: subscription.billing,
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-background p-5" >
        <FlatList 
          ListHeaderComponent={() => (
            <>
              <View className="home-header">
                <View className="home-user">
                  {user?.imageUrl ? (
                    <Image
                      accessibilityLabel={`${displayName}'s profile picture`}
                      source={{ uri: user.imageUrl }}
                      resizeMode="cover"
                      className="home-avatar"
                    />
                  ) : (
                    <View className="home-avatar items-center justify-center bg-accent">
                      <Text className="text-xl font-sans-bold text-white">{initials}</Text>
                    </View>
                  )}
                  <Text className="home-user-name">{displayName}</Text>
                </View>
                <Image source={icons.add} className="home-add-icon"/>
              </View>

              <View className="home-balance-card">
                <Text className="home-balance-label">Balance</Text>
                <View className="home-balance-row">
                  <Text className="home-balance-amount">{formatCurrency(HOME_BALANCE.amount)}</Text>
                  <Text className="home-balance-date">{dayjs(HOME_BALANCE.nextRenewalDate).format("MM/DD")}</Text>
                </View>
              </View>

              <View className="mb-5">
                <ListHeading title="Upcoming"/>
                <FlatList 
                  data={UPCOMING_SUBSCRIPTIONS}
                  renderItem={({ item }) => <UpcomingSubscriptionCard {...item} />}
                  keyExtractor={(item) => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  ListEmptyComponent={<Text className="home-empty-state">
                    No upcoming renewals yet.</Text>}
                />
              </View>

              <ListHeading title="All Subscriptions"/>
            </>
          )}
          keyExtractor={(item) => item.id} 
          data={HOME_SUBSCRIPTIONS} 
          renderItem={({ item }) => (
            <SubscriptionCard 
              { ...item }
              expanded={expandedSubscriptionId === item.id}
              onPress={() => handleSubscriptionPress(item)}
            />
          )} 
          extraData={expandedSubscriptionId}
          ItemSeparatorComponent={() => <View className="h-4"/>}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Text className="home-empty-state">
              No subscriptions yet.
            </Text>
          }
          contentContainerClassName="pb-30"
        />
    </SafeAreaView>
  );
}