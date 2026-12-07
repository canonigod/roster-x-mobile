import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { requestAppleCredential } from './appleSignIn';

export async function deleteAccount() {
 const current = await supabase.auth.getUser();
 if (current.error || !current.data.user) throw new Error('Sign in again before deleting your account.');
 const user = current.data.user;
 const apple = user.identities?.some(identity => identity.provider === 'apple') ? await requestAppleCredential() : undefined;
 if (user.identities?.some(identity => identity.provider === 'apple') && !apple) return;
 if (apple && !apple.authorizationCode) throw new Error('Apple did not return an authorization code. Try again.');
 const refreshed = await supabase.auth.refreshSession();
 if (refreshed.error || !refreshed.data.session) throw new Error('Sign in again before deleting your account.');
 const result = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE', apple } });
 if (result.error || result.data?.deleted !== true) {
  const details = await result.error?.context?.json?.().catch(() => null);
  throw new Error(details?.error || result.data?.error || result.error?.message || 'Account deletion failed. Try again.');
 }
 await supabase.auth.signOut({ scope: 'local' });
 const pendingKeys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(`championship-pending:${user.id}:`));
 await AsyncStorage.multiRemove([`savedGame:${user.id}`, `matchChecklist:${user.id}`, ...pendingKeys]);
}
