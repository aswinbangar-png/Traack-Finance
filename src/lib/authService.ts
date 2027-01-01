import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, MEMBER_AUTH_DOMAIN, withSecondaryAuth } from './firebase';
import {
  isStrictEmail,
  isSynthEmail,
  isValidPassword,
  normEmail,
  normLoginId,
  normPhone,
} from './format';
import { DEFAULT_NOTIF_PREFS } from './constants';
import type { CreatedLoginCard, Member, UserDoc } from '../types';

export function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const msg = (err as { message?: string })?.message || 'Authentication failed.';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Incorrect credentials. Please verify your Login ID/email and password.';
    case 'auth/user-not-found':
      return 'No account found with those details.';
    case 'auth/email-already-in-use':
      return 'That email or Login ID is already registered.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    case 'permission-denied':
      return 'Access denied by Firestore security rules. Please contact the administrator.';
    default:
      return msg.replace(/^Firebase:\s*/i, '').replace(/\(auth\/[^)]+\)\.?$/i, '').trim() || msg;
  }
}

export async function checkBootstrapExists(): Promise<boolean> {
  if (!isFirebaseConfigured || !db) return true;
  try {
    const snap = await getDoc(doc(db, 'appMeta', 'bootstrap'));
    return snap.exists() && snap.data()?.initialized === true;
  } catch {
    return true;
  }
}

export async function resolveAuthIdentifier(
  rawInput: string,
): Promise<{ authEmail?: string; loginId?: string; isRealEmail?: boolean; error?: string }> {
  const raw = rawInput.trim();
  if (!raw) return { error: 'Enter your Login ID, mobile number, or email address.' };
  if (raw.includes('@')) {
    const em = normEmail(raw);
    return { authEmail: em, isRealEmail: !isSynthEmail(em) };
  }
  if (!db) return { error: 'Login ID lookup requires Firebase cloud connection.' };

  const digits = normPhone(raw);
  const looksMobile = !/[a-zA-Z]/.test(raw) && digits.length >= 7;
  if (looksMobile) {
    try {
      const snap = await getDoc(doc(db, 'loginLookup', `mob_${digits}`));
      if (snap.exists() && snap.data()?.authEmail) {
        const d = snap.data();
        return {
          authEmail: String(d.authEmail),
          loginId: String(d.loginId || ''),
          isRealEmail: !isSynthEmail(String(d.authEmail)),
        };
      }
      return { error: `No account found for mobile number ${raw}.` };
    } catch (err) {
      return { error: friendlyAuthError(err) };
    }
  }

  const idKey = raw.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!idKey) return { error: 'Enter a valid Login ID, mobile number, or email address.' };
  try {
    const snap = await getDoc(doc(db, 'loginLookup', `id_${idKey}`));
    if (snap.exists() && snap.data()?.authEmail) {
      const d = snap.data();
      return {
        authEmail: String(d.authEmail),
        loginId: String(d.loginId || raw.toUpperCase()),
        isRealEmail: !isSynthEmail(String(d.authEmail)),
      };
    }
    return { error: `No account found for Login ID "${raw}". Ask your administrator for access.` };
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function signInWithIdentifier(
  identifier: string,
  password: string,
  remember: boolean,
): Promise<{ userDoc?: UserDoc; error?: string }> {
  if (!auth || !db) return { error: 'Firebase is not configured.' };
  const resolved = await resolveAuthIdentifier(identifier);
  if (resolved.error || !resolved.authEmail) return { error: resolved.error || 'Invalid identifier.' };
  try {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
    const cred = await signInWithEmailAndPassword(auth, resolved.authEmail, password);
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    if (!snap.exists()) {
      await signOut(auth);
      return { error: 'Account profile not found. Please contact your administrator.' };
    }
    const uDoc = snap.data() as UserDoc;
    if (uDoc.status === 'disabled') {
      await signOut(auth);
      return { error: 'This account has been deactivated by an administrator.' };
    }
    try {
      await updateDoc(doc(db, 'users', cred.user.uid), {
        lastLoginAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // non-fatal
    }
    return { userDoc: uDoc };
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function bootstrapFirstAdmin(params: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  poolName: string;
  phone?: string;
}): Promise<{ userDoc?: UserDoc; error?: string }> {
  if (!auth || !db) return { error: 'Firebase is not configured.' };
  const name = params.name.trim();
  const email = normEmail(params.email);
  const poolName = params.poolName.trim() || 'Traack Investment Pool';
  if (!name) return { error: 'Enter your full name.' };
  if (!isStrictEmail(email)) return { error: 'Enter a valid email address.' };
  if (!isValidPassword(params.password)) return { error: 'Password must be at least 6 characters.' };
  if (params.password !== params.confirmPassword) return { error: 'Passwords do not match.' };

  try {
    const already = await checkBootstrapExists();
    if (already) return { error: 'An administrator has already been set up for this workspace.' };

    const cred = await createUserWithEmailAndPassword(auth, email, params.password);
    await updateProfile(cred.user, { displayName: name });
    const now = new Date().toISOString();
    const loginId = normLoginId(`${name.replace(/[^A-Za-z0-9]/g, '').slice(0, 5) || 'ADMIN'}01`);
    const phone = normPhone(params.phone);

    const userDoc: UserDoc = {
      uid: cred.user.uid,
      name,
      email,
      authEmail: email,
      phone,
      loginId,
      role: 'admin',
      status: 'active',
      notificationPrefs: DEFAULT_NOTIF_PREFS,
      tourCompleted: false,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'appMeta', 'bootstrap'), {
      initialized: true,
      adminUid: cred.user.uid,
      poolName,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'users', cred.user.uid), userDoc);
    batch.set(doc(db, 'loginLookup', `id_${loginId.toLowerCase()}`), {
      authEmail: email,
      kind: 'id',
      loginId,
      uid: cred.user.uid,
      updatedAt: now,
    });
    if (phone.length >= 7) {
      batch.set(doc(db, 'loginLookup', `mob_${phone}`), {
        authEmail: email,
        kind: 'mob',
        loginId,
        phone,
        uid: cred.user.uid,
        updatedAt: now,
      });
    }
    batch.set(doc(db, 'settings', 'pool'), {
      poolName,
      currency: 'INR',
      cash: 0,
      ltcgExemptionLimit: 125000,
      updatedAt: now,
    });
    await batch.commit();
    return { userDoc };
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function activateMemberInvite(params: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{ userDoc?: UserDoc; error?: string }> {
  if (!auth || !db) return { error: 'Firebase is not configured.' };
  const email = normEmail(params.email);
  const name = params.name.trim();
  if (!name) return { error: 'Enter your full name.' };
  if (!isStrictEmail(email)) return { error: 'Enter the invited email address.' };
  if (!isValidPassword(params.password)) return { error: 'Password must be at least 6 characters.' };
  if (params.password !== params.confirmPassword) return { error: 'Passwords do not match.' };

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, params.password);
    const inviteRef = doc(db, 'invites', email);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists() || inviteSnap.data()?.status !== 'pending') {
      await cred.user.delete().catch(() => {});
      return { error: 'No pending invite found for this email. Ask your administrator to invite you.' };
    }
    const inv = inviteSnap.data();
    const now = new Date().toISOString();
    const userDoc: UserDoc = {
      uid: cred.user.uid,
      name,
      email,
      authEmail: email,
      phone: normPhone(String(inv.phone || '')),
      loginId: normLoginId(String(inv.loginId || name.slice(0, 5) + '101')),
      role: 'member',
      status: 'active',
      memberId: inv.memberId ? String(inv.memberId) : undefined,
      notificationPrefs: DEFAULT_NOTIF_PREFS,
      tourCompleted: false,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', cred.user.uid), userDoc);
    batch.update(inviteRef, {
      status: 'claimed',
      claimedByUid: cred.user.uid,
      claimedAt: now,
      updatedAt: now,
    });
    await batch.commit();
    await updateProfile(cred.user, { displayName: name });
    return { userDoc };
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function requestPasswordReset(rawInput: string): Promise<{ ok?: string; error?: string }> {
  if (!auth) return { error: 'Firebase is not configured.' };
  const resolved = await resolveAuthIdentifier(rawInput);
  if (resolved.error || !resolved.authEmail) return { error: resolved.error || 'Account not found.' };
  if (!resolved.isRealEmail) {
    return {
      error:
        'This account uses a Login ID without a real email address. Ask your administrator to issue a temporary password.',
    };
  }
  try {
    await sendPasswordResetEmail(auth, resolved.authEmail);
    return { ok: `Password reset email sent to ${resolved.authEmail}. Check your inbox and spam folder.` };
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ error?: string }> {
  if (!auth?.currentUser || !auth.currentUser.email) {
    return { error: 'You must be signed in to change your password.' };
  }
  if (!isValidPassword(newPassword)) return { error: 'New password must be at least 6 characters.' };
  try {
    const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
    await reauthenticateWithCredential(auth.currentUser, cred);
    await updatePassword(auth.currentUser, newPassword);
    return {};
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function signOutUser(): Promise<void> {
  if (auth) await signOut(auth);
}

/** Admin provisions login credentials for a member without logging out the admin */
export async function provisionMemberAccount(params: {
  member: Member;
  loginId: string;
  phone?: string;
  email?: string;
  tempPassword: string;
  role: 'admin' | 'member';
}): Promise<{ userDoc?: UserDoc; card?: CreatedLoginCard; error?: string }> {
  if (!db) return { error: 'Firebase is not configured.' };
  const loginId = normLoginId(params.loginId);
  if (!loginId) return { error: 'Login ID is required.' };
  if (!isValidPassword(params.tempPassword)) {
    return { error: 'Temporary password must be at least 6 characters.' };
  }
  const realEmail = params.email && isStrictEmail(params.email) ? normEmail(params.email) : '';
  const authEmail = realEmail || `${loginId.toLowerCase()}@${MEMBER_AUTH_DOMAIN}`;
  const phone = normPhone(params.phone || params.member.phone);

  try {
    const newUid = await withSecondaryAuth(async (secAuth) => {
      const cred = await createUserWithEmailAndPassword(secAuth, authEmail, params.tempPassword);
      await updateProfile(cred.user, { displayName: params.member.name });
      return cred.user.uid;
    });

    const now = new Date().toISOString();
    const userDoc: UserDoc = {
      uid: newUid,
      name: params.member.name,
      email: realEmail,
      authEmail,
      phone,
      loginId,
      role: params.role,
      status: 'active',
      memberId: params.member.id,
      notificationPrefs: DEFAULT_NOTIF_PREFS,
      tourCompleted: false,
      createdAt: now,
      updatedAt: now,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', newUid), userDoc);
    batch.set(doc(db, 'loginLookup', `id_${loginId.toLowerCase()}`), {
      authEmail,
      kind: 'id',
      loginId,
      uid: newUid,
      updatedAt: now,
    });
    if (phone.length >= 7) {
      batch.set(doc(db, 'loginLookup', `mob_${phone}`), {
        authEmail,
        kind: 'mob',
        loginId,
        phone,
        uid: newUid,
        updatedAt: now,
      });
    }
    batch.update(doc(db, 'members', params.member.id), {
      linkedUid: newUid,
      loginId,
      phone,
      email: realEmail,
    });
    await batch.commit();

    return {
      userDoc,
      card: {
        name: params.member.name,
        loginId,
        phone,
        email: realEmail,
        pin: params.tempPassword,
        mode: 'credentials',
      },
    };
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function createEmailInvite(params: {
  member: Member;
  email: string;
  loginId: string;
  role: 'admin' | 'member';
  invitedByUid: string;
}): Promise<{ card?: CreatedLoginCard; error?: string }> {
  if (!db) return { error: 'Firebase is not configured.' };
  const email = normEmail(params.email);
  if (!isStrictEmail(email)) return { error: 'Enter a valid email address for the invite.' };
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'invites', email), {
      email,
      name: params.member.name,
      phone: normPhone(params.member.phone),
      loginId: normLoginId(params.loginId),
      memberId: params.member.id,
      role: params.role,
      status: 'pending',
      invitedByUid: params.invitedByUid,
      createdAt: now,
      updatedAt: now,
    });
    return {
      card: {
        name: params.member.name,
        loginId: normLoginId(params.loginId),
        phone: normPhone(params.member.phone),
        email,
        mode: 'invite',
      },
    };
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function listCloudUsers(): Promise<UserDoc[]> {
  if (!db) return [];
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => d.data() as UserDoc);
}

export async function updateCloudUserAccount(
  existing: UserDoc,
  updates: { name: string; phone: string; email: string; loginId: string; role: 'admin' | 'member'; status: 'active' | 'disabled'; memberId?: string },
): Promise<{ error?: string }> {
  if (!db) return { error: 'Firebase is not configured.' };
  const now = new Date().toISOString();
  const newLid = normLoginId(updates.loginId);
  const newPh = normPhone(updates.phone);
  const oldLid = normLoginId(existing.loginId);
  const oldPh = normPhone(existing.phone);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', existing.uid), {
      name: updates.name.trim(),
      phone: newPh,
      email: normEmail(updates.email),
      loginId: newLid,
      role: updates.role,
      status: updates.status,
      memberId: updates.memberId || '',
      updatedAt: now,
    });
    if (oldLid && oldLid !== newLid) {
      batch.delete(doc(db, 'loginLookup', `id_${oldLid.toLowerCase()}`));
    }
    if (newLid) {
      batch.set(doc(db, 'loginLookup', `id_${newLid.toLowerCase()}`), {
        authEmail: existing.authEmail,
        kind: 'id',
        loginId: newLid,
        uid: existing.uid,
        updatedAt: now,
      });
    }
    if (oldPh && oldPh !== newPh) {
      batch.delete(doc(db, 'loginLookup', `mob_${oldPh}`));
    }
    if (newPh.length >= 7) {
      batch.set(doc(db, 'loginLookup', `mob_${newPh}`), {
        authEmail: existing.authEmail,
        kind: 'mob',
        loginId: newLid,
        phone: newPh,
        uid: existing.uid,
        updatedAt: now,
      });
    }
    await batch.commit();
    return {};
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export async function removeCloudUser(u: UserDoc): Promise<{ error?: string }> {
  if (!db) return { error: 'Firebase is not configured.' };
  try {
    await deleteDoc(doc(db, 'users', u.uid));
    if (u.loginId) await deleteDoc(doc(db, 'loginLookup', `id_${u.loginId.toLowerCase()}`)).catch(() => {});
    if (u.phone && normPhone(u.phone).length >= 7) {
      await deleteDoc(doc(db, 'loginLookup', `mob_${normPhone(u.phone)}`)).catch(() => {});
    }
    return {};
  } catch (err) {
    return { error: friendlyAuthError(err) };
  }
}

export function buildShareLoginMessage(card: CreatedLoginCard): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://traackfinance.app';
  const lines = [
    'Traack Finance — Account Login Details',
    `App Link: ${origin}`,
    `Name: ${card.name}`,
    card.loginId ? `Login ID: ${card.loginId}` : '',
    card.phone ? `Mobile: ${card.phone}` : '',
    card.email ? `Email: ${card.email}` : '',
    card.mode === 'invite'
      ? 'Activation: Open the app, choose "Activate Invite", enter your email, and set your password.'
      : card.pin
        ? `Temporary Password / PIN: ${card.pin}`
        : '',
    '',
    'After signing in, you can change your password anytime from Settings.',
  ];
  return lines.filter((l, i, arr) => l !== '' || (i > 0 && arr[i - 1] !== '')).join('\n');
}
