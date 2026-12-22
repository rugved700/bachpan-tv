import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatChannelNumber } from '../data/channels';
import { authClient, getAuthBearerToken, isAuthConfigured } from '../lib/auth';
import {
  claimFirstAdmin,
  createChannel,
  deleteChannel,
  fetchAdminMe,
  fetchAdminStatus,
  fetchAllChannels,
  isApiConfigured,
  updateChannel,
  uploadChannelVideo,
} from '../services/channelsApi';

const EMPTY_GROUPS = { '2010s': [], '1990s': [] };

function getNextChannelNumber(list) {
  if (!list || list.length === 0) return 1;
  const max = list.reduce((acc, ch) => Math.max(acc, Number(ch.number) || 0), 0);
  return Math.min(99, max + 1);
}

export function AdminDashboard({ onBackToTv, onChannelsChanged }) {
  const [authLoading, setAuthLoading] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [authMode, setAuthMode] = useState('signin'); // 'signin' | 'setup'
  const [sessionUser, setSessionUser] = useState(null); // { userId, email, isAdmin }
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Auth form fields
  const [setupName, setSetupName] = useState('Admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Dashboard state
  const [activeEra, setActiveEra] = useState('2010s');
  const [channelsByEra, setChannelsByEra] = useState(EMPTY_GROUPS);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [toast, setToast] = useState(null); // { kind: 'ok' | 'error', text }

  // Add Channel form state
  const [newNumber, setNewNumber] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newNetwork, setNewNetwork] = useState('');
  const [newSchedule, setNewSchedule] = useState('');
  const [newVideoMode, setNewVideoMode] = useState('upload'); // 'upload' | 'url' | 'none'
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newVideoFile, setNewVideoFile] = useState(null);
  const [adding, setAdding] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const addFileInputRef = useRef(null);

  // Edit Channel inline state
  const [editingId, setEditingId] = useState(null);
  const [editNumber, setEditNumber] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editNetwork, setEditNetwork] = useState('');
  const [editSchedule, setEditSchedule] = useState('');
  const [editVideoMode, setEditVideoMode] = useState('keep'); // 'keep' | 'upload' | 'url' | 'clear'
  const [editVideoUrl, setEditVideoUrl] = useState('');
  const [editVideoFile, setEditVideoFile] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editUploadProgress, setEditUploadProgress] = useState(0);

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const showToast = useCallback((kind, text) => {
    setToast({ kind, text, ts: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadChannels = useCallback(async () => {
    setLoadingChannels(true);
    try {
      const data = await fetchAllChannels();
      setChannelsByEra({
        '2010s': Array.isArray(data?.['2010s']) ? data['2010s'] : [],
        '1990s': Array.isArray(data?.['1990s']) ? data['1990s'] : [],
      });
      if (typeof onChannelsChanged === 'function') {
        onChannelsChanged(data);
      }
    } catch (err) {
      showToast('error', err.message || 'Failed to load channels.');
    } finally {
      setLoadingChannels(false);
    }
  }, [onChannelsChanged, showToast]);

  const hydrateAuthState = useCallback(async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const status = await fetchAdminStatus();
      const adminExists = Boolean(status?.hasAdmin);
      setHasAdmin(adminExists);
      setAuthMode(adminExists ? 'signin' : 'setup');

      if (!authClient) {
        setSessionUser(null);
        return;
      }

      const { data: sessionData } = await authClient.getSession();
      if (!sessionData?.user) {
        setSessionUser(null);
        return;
      }

      const token = await getAuthBearerToken();
      if (!token) {
        setSessionUser(null);
        return;
      }

      const me = await fetchAdminMe(token);
      setSessionUser({
        userId: me.userId,
        email: me.email || sessionData.user.email || '',
        isAdmin: Boolean(me.isAdmin),
      });
      setHasAdmin(Boolean(me.hasAdmin));
    } catch (err) {
      setAuthError(err.message || 'Could not verify admin session.');
      setSessionUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrateAuthState();
  }, [hydrateAuthState]);

  useEffect(() => {
    if (sessionUser?.isAdmin) {
      loadChannels();
    }
  }, [sessionUser?.isAdmin, loadChannels]);

  const currentList = useMemo(
    () => channelsByEra[activeEra] || [],
    [channelsByEra, activeEra]
  );

  // Suggest next channel number whenever era or list changes
  useEffect(() => {
    setNewNumber(String(getNextChannelNumber(currentList)));
    setEditingId(null);
    setConfirmDeleteId(null);
  }, [activeEra, currentList.length]);

  const handleSignIn = async (e) => {
    e.preventDefault();
    if (!authClient) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      const { error } = await authClient.signIn.email({
        email: email.trim(),
        password,
      });
      if (error) {
        setAuthError(error.message || 'Invalid email or password.');
        return;
      }
      const token = await getAuthBearerToken();
      if (!token) {
        setAuthError('Signed in, but could not obtain session token.');
        return;
      }
      const me = await fetchAdminMe(token);
      setHasAdmin(Boolean(me.hasAdmin));
      setSessionUser({
        userId: me.userId,
        email: me.email || email.trim(),
        isAdmin: Boolean(me.isAdmin),
      });
      setPassword('');
    } catch (err) {
      setAuthError(err.message || 'Sign in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleInitialSetup = async (e) => {
    e.preventDefault();
    if (!authClient) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      const cleanEmail = email.trim();
      const { error } = await authClient.signUp.email({
        name: setupName.trim() || 'Admin',
        email: cleanEmail,
        password,
      });
      if (error) {
        setAuthError(error.message || 'Could not create admin account.');
        return;
      }
      const token = await getAuthBearerToken();
      if (!token) {
        setAuthError('Account created, but could not obtain session token.');
        return;
      }
      const claimed = await claimFirstAdmin(token);
      setHasAdmin(true);
      setSessionUser({
        userId: claimed.userId,
        email: claimed.email || cleanEmail,
        isAdmin: true,
      });
      setPassword('');
      showToast('ok', 'Admin account created and locked to your login.');
    } catch (err) {
      setAuthError(err.message || 'Admin setup failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleClaimIfUnclaimed = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      const token = await getAuthBearerToken();
      if (!token) {
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      const claimed = await claimFirstAdmin(token);
      setHasAdmin(true);
      setSessionUser({
        userId: claimed.userId,
        email: claimed.email || sessionUser?.email || '',
        isAdmin: true,
      });
      showToast('ok', 'Admin role claimed successfully.');
    } catch (err) {
      setAuthError(err.message || 'Could not claim admin role.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      if (authClient) {
        await authClient.signOut();
      }
    } finally {
      setSessionUser(null);
      setPassword('');
      setAuthError('');
    }
  };

  const handleAddChannel = async (e) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      showToast('error', 'Please enter a channel title.');
      return;
    }

    setAdding(true);
    setUploadProgress(0);
    try {
      const token = await getAuthBearerToken();
      if (!token) {
        throw new Error('Session expired. Please sign in again.');
      }

      let videoUrl = null;
      let storageKey = null;

      if (newVideoMode === 'upload') {
        if (!newVideoFile) {
          throw new Error('Select a video file (.mp4/.webm) or switch video mode.');
        }
        const uploaded = await uploadChannelVideo(
          token,
          newVideoFile,
          activeEra,
          title,
          setUploadProgress
        );
        videoUrl = uploaded.videoUrl;
        storageKey = uploaded.storageKey;
      } else if (newVideoMode === 'url') {
        const cleaned = newVideoUrl.trim();
        if (!cleaned) {
          throw new Error('Paste a video URL or choose None (No Signal).');
        }
        videoUrl = cleaned;
      }

      const parsedNum = parseInt(newNumber, 10);
      await createChannel(token, {
        era: activeEra,
        number: Number.isInteger(parsedNum) ? parsedNum : undefined,
        name: title,
        network: newNetwork.trim(),
        schedule: newSchedule.trim(),
        videoUrl,
        storageKey,
      });

      setNewTitle('');
      setNewNetwork('');
      setNewSchedule('');
      setNewVideoUrl('');
      setNewVideoFile(null);
      setUploadProgress(0);
      if (addFileInputRef.current) {
        addFileInputRef.current.value = '';
      }

      showToast('ok', `Added "${title}" to ${activeEra} channel list.`);
      await loadChannels();
    } catch (err) {
      showToast('error', err.message || 'Failed to add channel.');
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (ch) => {
    setConfirmDeleteId(null);
    setEditingId(ch.id);
    setEditNumber(String(ch.number));
    setEditTitle(ch.name);
    setEditNetwork(ch.network || '');
    setEditSchedule(ch.schedule || '');
    setEditVideoMode('keep');
    setEditVideoUrl(ch.video || '');
    setEditVideoFile(null);
    setEditUploadProgress(0);
  };

  const handleSaveEdit = async (e, ch) => {
    e.preventDefault();
    const title = editTitle.trim();
    if (!title) {
      showToast('error', 'Channel title cannot be empty.');
      return;
    }

    setSavingEdit(true);
    setEditUploadProgress(0);
    try {
      const token = await getAuthBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');

      const payload = {
        number: parseInt(editNumber, 10),
        name: title,
        network: editNetwork.trim(),
        schedule: editSchedule.trim(),
      };

      if (editVideoMode === 'upload') {
        if (!editVideoFile) {
          throw new Error('Select a video file to upload.');
        }
        const uploaded = await uploadChannelVideo(
          token,
          editVideoFile,
          ch.era,
          title,
          setEditUploadProgress
        );
        payload.videoUrl = uploaded.videoUrl;
        payload.storageKey = uploaded.storageKey;
      } else if (editVideoMode === 'url') {
        const cleaned = editVideoUrl.trim();
        if (!cleaned) {
          throw new Error('Enter a valid video URL or choose Remove Video.');
        }
        payload.videoUrl = cleaned;
        payload.storageKey = null;
      } else if (editVideoMode === 'clear') {
        payload.videoUrl = null;
        payload.storageKey = null;
      }

      await updateChannel(token, ch.id, payload);
      setEditingId(null);
      showToast('ok', `Updated "${title}".`);
      await loadChannels();
    } catch (err) {
      showToast('error', err.message || 'Failed to update channel.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteChannel = async (ch) => {
    setDeletingId(ch.id);
    try {
      const token = await getAuthBearerToken();
      if (!token) throw new Error('Session expired. Please sign in again.');
      await deleteChannel(token, ch.id);
      setConfirmDeleteId(null);
      showToast('ok', `Removed "${ch.name}" from ${ch.era}.`);
      await loadChannels();
    } catch (err) {
      showToast('error', err.message || 'Failed to delete channel.');
    } finally {
      setDeletingId(null);
    }
  };

  const configMissing = !isAuthConfigured() || !isApiConfigured();

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <div className="admin-brand">
            <span className="admin-brand-mark" aria-hidden="true">
              BT
            </span>
            <div>
              <h1 className="admin-title">Bachpan.tv Admin</h1>
              <p className="admin-subtitle">
                Manage 2010s &amp; 1990s channel lineups and video uploads
              </p>
            </div>
          </div>

          <div className="admin-header-actions">
            {sessionUser?.email && (
              <span className="admin-user-pill" title={sessionUser.email}>
                {sessionUser.email}
              </span>
            )}
            <button type="button" className="admin-btn" onClick={onBackToTv}>
              ← Back to TV
            </button>
            {sessionUser && (
              <button
                type="button"
                className="admin-btn admin-btn--danger"
                onClick={handleSignOut}
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="admin-container">

        {toast && (
          <div
            className={`admin-toast ${toast.kind === 'error' ? 'is-error' : 'is-ok'}`}
            role="status"
          >
            <span>{toast.text}</span>
            <button
              type="button"
              className="admin-toast-close"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        {configMissing ? (
          <section className="admin-auth-card">
            <h2 className="admin-section-title">Configuration Missing</h2>
            <p className="admin-muted">
              Set <code>VITE_NEON_AUTH_URL</code> and <code>VITE_API_URL</code> in{' '}
              <code>.env.local</code> and restart Vite.
            </p>
          </section>
        ) : authLoading ? (
          <section className="admin-auth-card">
            <p className="admin-muted">Checking secure admin session...</p>
          </section>
        ) : !sessionUser ? (
          <section className="admin-auth-card">
            <div className="admin-auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signin'}
                className={`admin-auth-tab ${authMode === 'signin' ? 'is-active' : ''}`}
                onClick={() => {
                  setAuthMode('signin');
                  setAuthError('');
                }}
              >
                Admin Sign In
              </button>
              {!hasAdmin && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'setup'}
                  className={`admin-auth-tab ${authMode === 'setup' ? 'is-active' : ''}`}
                  onClick={() => {
                    setAuthMode('setup');
                    setAuthError('');
                  }}
                >
                  Initial Admin Setup
                </button>
              )}
            </div>

            {authMode === 'setup' && !hasAdmin ? (
              <form className="admin-form" onSubmit={handleInitialSetup}>
                <p className="admin-muted">
                  No admin account is registered yet. Create the first admin login to
                  lock this control room permanently to your account.
                </p>

                <label className="admin-field">
                  <span>Display Name</span>
                  <input
                    type="text"
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="Admin"
                    required
                    autoComplete="name"
                  />
                </label>

                <label className="admin-field">
                  <span>Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    autoComplete="email"
                  />
                </label>

                <label className="admin-field">
                  <span>Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    minLength={8}
                    required
                    autoComplete="new-password"
                  />
                </label>

                {authError && <p className="admin-error">{authError}</p>}

                <button
                  type="submit"
                  className="admin-btn admin-btn--primary"
                  disabled={authBusy}
                >
                  {authBusy ? 'Creating Admin...' : 'Create Admin Account'}
                </button>
              </form>
            ) : (
              <form className="admin-form" onSubmit={handleSignIn}>
                <p className="admin-muted">
                  Sign in with your authorized Bachpan.tv admin credentials.
                </p>

                <label className="admin-field">
                  <span>Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@example.com"
                    required
                    autoComplete="email"
                  />
                </label>

                <label className="admin-field">
                  <span>Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    autoComplete="current-password"
                  />
                </label>

                {authError && <p className="admin-error">{authError}</p>}

                <button
                  type="submit"
                  className="admin-btn admin-btn--primary"
                  disabled={authBusy}
                >
                  {authBusy ? 'Signing In...' : 'Sign In'}
                </button>
              </form>
            )}
          </section>
        ) : !sessionUser.isAdmin ? (
          <section className="admin-auth-card">
            <h2 className="admin-section-title">
              {hasAdmin ? 'Access Denied' : 'Claim Admin Access'}
            </h2>
            {hasAdmin ? (
              <p className="admin-muted">
                Signed in as <strong>{sessionUser.email}</strong>, which is not
                authorized as a Bachpan.tv administrator.
              </p>
            ) : (
              <>
                <p className="admin-muted">
                  You are signed in as <strong>{sessionUser.email}</strong>. No admin
                  exists yet — click below to claim admin control for this account.
                </p>
                {authError && <p className="admin-error">{authError}</p>}
                <button
                  type="button"
                  className="admin-btn admin-btn--primary"
                  disabled={authBusy}
                  onClick={handleClaimIfUnclaimed}
                >
                  {authBusy ? 'Claiming...' : 'Claim Admin Role'}
                </button>
              </>
            )}
          </section>
        ) : (
          <main className="admin-main">
            {/* Two Era Tabs */}
            <nav className="admin-era-tabs" aria-label="Broadcast eras">
              {(['2010s', '1990s']).map((eraKey) => {
                const count = (channelsByEra[eraKey] || []).length;
                const isActive = activeEra === eraKey;
                return (
                  <button
                    key={eraKey}
                    type="button"
                    className={`admin-era-tab ${isActive ? 'is-active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => setActiveEra(eraKey)}
                  >
                    <span className="admin-era-tab-label">{eraKey} Era</span>
                    <span className="admin-era-tab-count">{count} CH</span>
                  </button>
                );
              })}
            </nav>

            {/* Add New Channel Card */}
            <section className="admin-panel">
              <h2 className="admin-section-title">Add New Channel ({activeEra})</h2>
              <form className="admin-add-form" onSubmit={handleAddChannel}>
                <div className="admin-form-grid">
                  <label className="admin-field admin-field--narrow">
                    <span>CH #</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={newNumber}
                      onChange={(e) => setNewNumber(e.target.value)}
                      required
                    />
                  </label>

                  <label className="admin-field admin-field--wide">
                    <span>Channel / Show Title *</span>
                    <input
                      type="text"
                      maxLength={80}
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g. Recess, Richie Rich, Shaktimaan"
                      required
                    />
                  </label>

                  <label className="admin-field">
                    <span>Network (optional)</span>
                    <input
                      type="text"
                      maxLength={60}
                      value={newNetwork}
                      onChange={(e) => setNewNetwork(e.target.value)}
                      placeholder="e.g. Pogo, DD National"
                    />
                  </label>

                  <label className="admin-field">
                    <span>Time Slot (optional)</span>
                    <input
                      type="text"
                      maxLength={32}
                      value={newSchedule}
                      onChange={(e) => setNewSchedule(e.target.value)}
                      placeholder="e.g. 05:30 PM"
                    />
                  </label>
                </div>

                <div className="admin-video-source">
                  <span className="admin-label">Video Source</span>
                  <div className="admin-mode-toggle">
                    <button
                      type="button"
                      className={`admin-mode-btn ${newVideoMode === 'upload' ? 'is-active' : ''}`}
                      onClick={() => setNewVideoMode('upload')}
                    >
                      Upload Video File
                    </button>
                    <button
                      type="button"
                      className={`admin-mode-btn ${newVideoMode === 'url' ? 'is-active' : ''}`}
                      onClick={() => setNewVideoMode('url')}
                    >
                      Paste Video URL
                    </button>
                    <button
                      type="button"
                      className={`admin-mode-btn ${newVideoMode === 'none' ? 'is-active' : ''}`}
                      onClick={() => setNewVideoMode('none')}
                    >
                      None (No Signal)
                    </button>
                  </div>

                  {newVideoMode === 'upload' && (
                    <div className="admin-upload-box">
                      <input
                        ref={addFileInputRef}
                        type="file"
                        accept="video/mp4,video/webm,video/ogg,video/quicktime"
                        onChange={(e) => setNewVideoFile(e.target.files?.[0] || null)}
                      />
                      <span className="admin-file-hint">
                        {newVideoFile
                          ? `${newVideoFile.name} (${(newVideoFile.size / (1024 * 1024)).toFixed(1)} MB)`
                          : 'MP4, WebM, OGG, or MOV up to 500 MB (direct upload to Neon Object Storage)'}
                      </span>
                    </div>
                  )}

                  {newVideoMode === 'url' && (
                    <input
                      type="url"
                      className="admin-url-input"
                      value={newVideoUrl}
                      onChange={(e) => setNewVideoUrl(e.target.value)}
                      placeholder="https://example.com/show.mp4"
                    />
                  )}
                </div>

                {adding && newVideoMode === 'upload' && (
                  <div className="admin-progress">
                    <div
                      className="admin-progress-bar"
                      style={{ width: `${uploadProgress}%` }}
                    />
                    <span className="admin-progress-label">
                      Uploading video... {uploadProgress}%
                    </span>
                  </div>
                )}

                <div className="admin-form-actions">
                  <button
                    type="submit"
                    className="admin-btn admin-btn--primary"
                    disabled={adding}
                  >
                    {adding ? 'Saving Channel...' : `+ Add to ${activeEra}`}
                  </button>
                </div>
              </form>
            </section>

            {/* Channel List Management Panel */}
            <section className="admin-panel">
              <div className="admin-panel-head">
                <h2 className="admin-section-title">
                  {activeEra} Channel Lineup ({currentList.length})
                </h2>
                <button
                  type="button"
                  className="admin-btn"
                  onClick={loadChannels}
                  disabled={loadingChannels}
                >
                  {loadingChannels ? 'Refreshing...' : '↻ Refresh'}
                </button>
              </div>

              {loadingChannels && currentList.length === 0 ? (
                <p className="admin-muted">Loading channels from database...</p>
              ) : currentList.length === 0 ? (
                <div className="admin-empty-state">
                  <p className="admin-empty-title">
                    No channels in {activeEra} yet
                  </p>
                  <p className="admin-empty-sub">
                    Add your first channel above to populate the {activeEra} lineup.
                  </p>
                </div>
              ) : (
                <div className="admin-channel-list">
                  {currentList.map((ch) => {
                    const isEditing = editingId === ch.id;
                    const isConfirmingDelete = confirmDeleteId === ch.id;

                    return (
                      <div key={ch.id} className="admin-channel-item">
                        <div className="admin-channel-row">
                          <span className="admin-ch-num">
                            {formatChannelNumber(ch.number)}
                          </span>
                          <div className="admin-ch-meta">
                            <span className="admin-ch-name">{ch.name}</span>
                            <span className="admin-ch-sub">
                              {[ch.network, ch.schedule].filter(Boolean).join(' • ') ||
                                `${ch.era} broadcast`}
                            </span>
                          </div>
                          <span
                            className={`admin-status-badge ${ch.video ? 'has-video' : 'no-video'}`}
                          >
                            {ch.video ? 'Video Ready' : 'No Signal'}
                          </span>
                          <div className="admin-row-actions">
                            <button
                              type="button"
                              className="admin-btn admin-btn--sm"
                              onClick={() => (isEditing ? setEditingId(null) : startEdit(ch))}
                            >
                              {isEditing ? 'Close' : 'Edit / Video'}
                            </button>

                            {isConfirmingDelete ? (
                              <>
                                <button
                                  type="button"
                                  className="admin-btn admin-btn--sm admin-btn--danger-solid"
                                  disabled={deletingId === ch.id}
                                  onClick={() => handleDeleteChannel(ch)}
                                >
                                  {deletingId === ch.id ? 'Removing...' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  className="admin-btn admin-btn--sm"
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="admin-btn admin-btn--sm admin-btn--danger"
                                onClick={() => {
                                  setEditingId(null);
                                  setConfirmDeleteId(ch.id);
                                }}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditing && (
                          <form
                            className="admin-edit-drawer"
                            onSubmit={(e) => handleSaveEdit(e, ch)}
                          >
                            <div className="admin-form-grid">
                              <label className="admin-field admin-field--narrow">
                                <span>CH #</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={editNumber}
                                  onChange={(e) => setEditNumber(e.target.value)}
                                  required
                                />
                              </label>
                              <label className="admin-field admin-field--wide">
                                <span>Title</span>
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={editTitle}
                                  onChange={(e) => setEditTitle(e.target.value)}
                                  required
                                />
                              </label>
                              <label className="admin-field">
                                <span>Network</span>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={editNetwork}
                                  onChange={(e) => setEditNetwork(e.target.value)}
                                />
                              </label>
                              <label className="admin-field">
                                <span>Time Slot</span>
                                <input
                                  type="text"
                                  maxLength={32}
                                  value={editSchedule}
                                  onChange={(e) => setEditSchedule(e.target.value)}
                                />
                              </label>
                            </div>

                            <div className="admin-video-source">
                              <span className="admin-label">Video</span>
                              <div className="admin-mode-toggle">
                                {[
                                  ['keep', 'Keep Current'],
                                  ['upload', 'Upload New File'],
                                  ['url', 'Set Video URL'],
                                  ['clear', 'Remove Video'],
                                ].map(([mode, label]) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    className={`admin-mode-btn ${editVideoMode === mode ? 'is-active' : ''}`}
                                    onClick={() => setEditVideoMode(mode)}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>

                              {editVideoMode === 'keep' && ch.video && (
                                <p className="admin-file-hint">Current: {ch.video}</p>
                              )}

                              {editVideoMode === 'upload' && (
                                <div className="admin-upload-box">
                                  <input
                                    type="file"
                                    accept="video/mp4,video/webm,video/ogg,video/quicktime"
                                    onChange={(e) =>
                                      setEditVideoFile(e.target.files?.[0] || null)
                                    }
                                  />
                                  <span className="admin-file-hint">
                                    {editVideoFile
                                      ? `${editVideoFile.name} (${(editVideoFile.size / (1024 * 1024)).toFixed(1)} MB)`
                                      : 'Choose .mp4, .webm, .ogg, or .mov video'}
                                  </span>
                                </div>
                              )}

                              {editVideoMode === 'url' && (
                                <input
                                  type="url"
                                  className="admin-url-input"
                                  value={editVideoUrl}
                                  onChange={(e) => setEditVideoUrl(e.target.value)}
                                  placeholder="https://example.com/show.mp4"
                                />
                              )}
                            </div>

                            {savingEdit && editVideoMode === 'upload' && (
                              <div className="admin-progress">
                                <div
                                  className="admin-progress-bar"
                                  style={{ width: `${editUploadProgress}%` }}
                                />
                                <span className="admin-progress-label">
                                  Uploading... {editUploadProgress}%
                                </span>
                              </div>
                            )}

                            <div className="admin-form-actions">
                              <button
                                type="submit"
                                className="admin-btn admin-btn--primary"
                                disabled={savingEdit}
                              >
                                {savingEdit ? 'Saving...' : 'Save Changes'}
                              </button>
                              <button
                                type="button"
                                className="admin-btn"
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
