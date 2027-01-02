// Firebase sign-in. The app works fully without it, so nothing here may block the stories.
(() => {
  'use strict';

  const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
  const config = window.CEDAR_FIREBASE || {};
  const enabled = Boolean(config.apiKey && config.authDomain);
  let sdk = null;
  let auth = null;
  let loading = null;
  let app = null;
  let store = null;

  const api = window.CedarAuth = { enabled, status: enabled ? 'loading' : 'off', user: null };
  const announce = () => window.dispatchEvent(new Event('cedar-auth'));

  function load() {
    if (!enabled || auth) return Promise.resolve();
    return loading ||= (async () => {
      try {
        const [appSdk, authSdk] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js')]);
        sdk = authSdk;
        app = appSdk.initializeApp(config);
        auth = sdk.getAuth(app);
        auth.languageCode = window.CedarText?.lang === 'zh' ? 'zh-TW' : 'en'; // Language of the emails it sends.
        sdk.onAuthStateChanged(auth, user => {
          api.user = user && { uid: user.uid, name: user.displayName || '', email: user.email || '', photo: user.photoURL || '', verified: user.emailVerified };
          api.status = 'ready';
          announce();
        });
      } catch (_) {
        api.status = 'offline';
        announce();
      } finally { loading = null; }
    })();
  }

  const MESSAGES = {
    'invalid-credential': 'That email and password don’t match. If you usually use Google, tap Continue with Google.',
    'email-already-in-use': 'That email already has an account. Try signing in instead.',
    'invalid-email': 'Please check your email address.',
    'weak-password': 'Please use at least 6 characters.',
    'too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
    'user-disabled': 'This account has been turned off.',
    'network-request-failed': 'You seem to be offline. Please try again.',
    'popup-blocked': 'Your browser blocked the Google window. Allow pop-ups, then try again.',
    'unauthorized-domain': 'Sign-in isn’t set up for this web address yet.',
    'operation-not-allowed': 'This way of signing in isn’t turned on yet.'
  };
  MESSAGES['wrong-password'] = MESSAGES['user-not-found'] = MESSAGES['invalid-credential'];

  // Turns Firebase errors into something a person can act on. Closing the Google window is not an error.
  async function attempt(work) {
    if (!auth) throw new Error(MESSAGES['network-request-failed']);
    try { await work(); return true; }
    catch (e) {
      const code = String(e?.code || '').replace('auth/', '');
      if (code === 'popup-closed-by-user' || code === 'cancelled-popup-request') return false;
      if (code === 'password-does-not-meet-requirements') throw new Error('Please choose a stronger password.');
      throw new Error(MESSAGES[code] || 'Something went wrong. Please try again.');
    }
  }

  // A popup, not a redirect: redirects lose the sign-in on Safari when the app is not on Firebase Hosting.
  api.google = () => attempt(() => {
    const provider = new sdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return sdk.signInWithPopup(auth, provider);
  });
  api.signIn = (email, password) => attempt(() => sdk.signInWithEmailAndPassword(auth, email, password));
  api.signUp = (email, password) => attempt(() => sdk.createUserWithEmailAndPassword(auth, email, password));
  api.reset = email => attempt(async () => {
    try { await sdk.sendPasswordResetEmail(auth, email); }
    catch (e) { if (e?.code !== 'auth/user-not-found') throw e; } // Never reveal who has an account.
  });
  api.token = () => auth.currentUser.getIdToken();
  api.signOut = () => attempt(() => sdk.signOut(auth));

  // Reads this person's Cedar data, lets merge() decide what to store, and writes it in one step.
  // It lives at users/{uid} in the field "cedar". Altar and Deeper use other fields of the same record, so only that field is written.
  // What it holds is locked on this device first (see lock.js).
  api.exchange = async (uid, merge) => {
    const fs = await import(SDK + 'firebase-firestore-lite.js');
    store ||= fs.getFirestore(app);
    const ref = fs.doc(store, 'users', uid);
    if (!VLock.isOpen) await VLock.check();
    if (!VLock.isOpen) throw Object.assign(new Error('locked'), { code: 'locked' });
    await fs.runTransaction(store, async tx => {
      if (auth.currentUser?.uid !== uid) throw new Error('signed out');
      const kept = (await tx.get(ref)).data()?.cedar, stored = await VLock.unpack('cedar', kept) ?? undefined;
      const next = merge(stored) || (kept && !kept.e ? stored : null); // Anything still readable is locked now.
      if (next) tx.set(ref, { cedar: await VLock.pack('cedar', next, fs.Bytes) }, { mergeFields: ['cedar'] });
    });
  };

  // Loaded when the Me or sign-in screen opens, or at once for someone already signed in, so the rest of the app starts faster.
  let wanted = false;
  api.load = () => {
    wanted = true;
    if (auth) auth.languageCode = window.CedarText?.lang === 'zh' ? 'zh-TW' : 'en';
    return load();
  };
  window.addEventListener('online', () => { if (wanted) load(); });
})();
