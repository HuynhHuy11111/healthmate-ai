export type TabRouteName = 'index' | 'nutrition' | 'activity' | 'chat' | 'profile';

export type RootStackParamList = {
  '(tabs)': undefined;
  '(auth)/welcome': undefined;
  '(auth)/login': undefined;
  '(auth)/register': undefined;
  '(auth)/forgot-password': undefined;
  'onboarding': undefined;
  'meal/[id]': { id: string };
  'sleep': undefined;
  'statistics': undefined;
};
