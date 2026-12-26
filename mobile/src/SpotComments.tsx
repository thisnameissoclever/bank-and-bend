import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {File} from 'expo-file-system';
import Svg, {Path} from 'react-native-svg';
import {MAX_COMMENT_PHOTO_BYTES} from '@bank-and-bend/core/photo-sanitize';
import type {CommentItem, CommentPhotoItem, CommentViewerState} from './comments-cache';
import {CommentsClientError, ensureCameraPermission} from './comments-client';
import type {MobileAccountRuntime} from './mobile-account';
import {cs} from './comments-styles';

const MAX_PHOTOS = 4;
const MAX_BODY = 4000;
const MAX_NAME = 64;

function formatCommentDate(displayDate: string | null, createdAt: string): string {
  if (displayDate && /^\d{4}-\d{2}-\d{2}$/.test(displayDate)) {
    const [year, month, day] = displayDate.split('-').map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day, 12));
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(utc);
  }
  const parsed = new Date(createdAt);
  if (!Number.isFinite(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/Los_Angeles',
  }).format(parsed);
}

function CloseIcon() {
  return (
    <Svg width={10} height={10} viewBox="0 0 10 10" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M2 2l6 6M8 2L2 8" stroke="#eef5f0" strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  );
}

function RadioPill({
  label,
  checked,
  disabled,
  onPress,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{checked, disabled}}
      disabled={disabled}
      onPress={onPress}
      style={[cs.radioPill, checked && cs.radioPillChecked, disabled && cs.primaryBtnDisabled]}
    >
      <View style={[cs.radioDot, checked && cs.radioDotChecked]}>
        {checked && <View style={cs.radioDotInner} />}
      </View>
      <Text style={[cs.radioText, checked && cs.radioTextChecked]}>{label}</Text>
    </Pressable>
  );
}

export function SpotComments({
  spotId,
  account,
  offline,
}: {
  spotId: string;
  account: MobileAccountRuntime;
  offline: boolean;
}) {
  const [userId, setUserId] = useState<string | null>(() => account.getFavorites().userId);

  useEffect(() => {
    const sync = () => setUserId(account.getFavorites().userId);
    sync();
    return account.subscribeFavorites(sync);
  }, [account]);

  const viewerKey = account.commentsCache.viewerKeyFor(userId);
  return (
    <SpotCommentsInner
      key={`${viewerKey}\0${spotId}`}
      spotId={spotId}
      account={account}
      userId={userId}
      viewerKey={viewerKey}
      offline={offline}
    />
  );
}

function SpotCommentsInner({
  spotId,
  account,
  userId,
  viewerKey,
  offline,
}: {
  spotId: string;
  account: MobileAccountRuntime;
  userId: string | null;
  viewerKey: string;
  offline: boolean;
}) {
  const commentsClient = account.commentsClient;
  const commentsCache = account.commentsCache;
  const [viewer, setViewer] = useState<CommentViewerState>(() => ({
    kind: userId ? 'account' : 'guest',
    username: userId ? account.getCachedUsername() : null,
    termsAccepted: false,
  }));
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [photosById, setPhotosById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [offlineUncached, setOfflineUncached] = useState(false);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  const [guestName, setGuestName] = useState('');
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [photos, setPhotos] = useState<CommentPhotoItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeIsError, setNoticeIsError] = useState(false);

  const [termsDialog, setTermsDialog] = useState<'post' | 'review' | null>(null);
  const [termsBusy, setTermsBusy] = useState(false);
  const [termsError, setTermsError] = useState('');
  const [pendingEditSubmit, setPendingEditSubmit] = useState<string | null>(null);
  const [guestPhotoPrompt, setGuestPhotoPrompt] = useState(false);
  const [photoSourceTarget, setPhotoSourceTarget] = useState<'new' | 'edit' | null>(null);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [editVisibility, setEditVisibility] = useState<'public' | 'private'>('public');
  const [editPhotos, setEditPhotos] = useState<CommentPhotoItem[]>([]);
  const [editBusy, setEditBusy] = useState(false);
  const [editUploading, setEditUploading] = useState(false);
  const [editError, setEditError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteBusyId, setDeleteBusyId] = useState<string | null>(null);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});
  const [blockingId, setBlockingId] = useState<string | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);

  const loadSeqRef = useRef(0);
  const editingIdRef = useRef<string | null>(null);
  const cacheEpochRef = useRef(commentsCache.captureEpoch());
  useEffect(() => {
    editingIdRef.current = editingId;
  }, [editingId]);
  const identityKey = `${viewerKey}\0${spotId}`;
  const activeIdentityRef = useRef(identityKey);
  useEffect(() => {
    activeIdentityRef.current = identityKey;
    return () => {
      activeIdentityRef.current = '';
    };
  }, [identityKey]);
  const isSignedIn = viewer.kind === 'account';
  const writesDisabled = offline || Boolean(loadError) || retrying;

  const persistList = useCallback((nextViewer: CommentViewerState, nextComments: CommentItem[]) => {
    if (account.getFavorites().userId !== userId) return;
    void commentsCache.writeSpot(viewerKey, spotId, {viewer: nextViewer, comments: nextComments}, cacheEpochRef.current);
  }, [account, userId, commentsCache, viewerKey, spotId]);

  const loadSinglePhoto = useCallback((photoId: string, expectedKey: string, expectedSpotId: string, seq: number) => {
    setFailedPhotoIds(prev => {
      if (!prev[photoId]) return prev;
      const next = {...prev};
      delete next[photoId];
      return next;
    });
    void commentsClient.fetchPhotoDataUri(photoId).then(dataUri => {
      if (loadSeqRef.current !== seq || activeIdentityRef.current !== `${expectedKey}\0${expectedSpotId}`) return;
      if (!dataUri) {
        setFailedPhotoIds(prev => ({...prev, [photoId]: true}));
        return;
      }
      if (account.getFavorites().userId !== userId) return;
      setPhotosById(prev => (prev[photoId] === dataUri ? prev : {...prev, [photoId]: dataUri}));
      void commentsCache.writePhoto(expectedKey, photoId, dataUri, cacheEpochRef.current);
    }).catch(() => {
      if (loadSeqRef.current !== seq || activeIdentityRef.current !== `${expectedKey}\0${expectedSpotId}`) return;
      setFailedPhotoIds(prev => ({...prev, [photoId]: true}));
    });
  }, [account, userId, commentsClient, commentsCache]);

  const hydratePhotos = useCallback((
    items: CommentItem[],
    known: Record<string, string>,
    expectedKey: string,
    expectedSpotId: string,
    seq: number,
  ) => {
    if (offline) return;
    const missing = new Set<string>();
    for (const comment of items) {
      for (const photo of comment.photos) {
        if (!known[photo.id]) missing.add(photo.id);
      }
    }
    for (const photoId of missing) {
      loadSinglePhoto(photoId, expectedKey, expectedSpotId, seq);
    }
  }, [offline, loadSinglePhoto]);

  const fetchOnline = useCallback(async (seq: number, existingPhotos: Record<string, string>): Promise<boolean> => {
    const keyAtStart = viewerKey;
    const spotAtStart = spotId;
    const attempt = async (retried: boolean): Promise<boolean> => {
      try {
        const result = await commentsClient.listComments(spotId);
        if (loadSeqRef.current !== seq || activeIdentityRef.current !== `${keyAtStart}\0${spotAtStart}`) return false;
        if (account.getFavorites().userId !== userId) return false;
        setViewer(result.viewer);
        setComments(result.comments);
        setOfflineUncached(false);
        setLoadError('');
        await commentsCache.writeSpot(
          keyAtStart,
          spotAtStart,
          {viewer: result.viewer, comments: result.comments},
          cacheEpochRef.current,
        );
        hydratePhotos(result.comments, existingPhotos, keyAtStart, spotAtStart, seq);
        return true;
      } catch (error) {
        if (loadSeqRef.current !== seq || activeIdentityRef.current !== `${keyAtStart}\0${spotAtStart}`) return false;
        if (error instanceof CommentsClientError && error.code === 'stale-session') {
          if (account.getFavorites().userId !== userId) return false;
          if (!retried) return attempt(true);
        }
        const msg =
          error instanceof CommentsClientError && error.message
            ? error.message
            : 'Could not load comments. Check your connection and try again.';
        setLoadError(msg);
        return false;
      } finally {
        if (loadSeqRef.current === seq) {
          setLoading(false);
          setRetrying(false);
        }
      }
    };
    return attempt(false);
  }, [account, userId, viewerKey, spotId, commentsClient, commentsCache, hydratePhotos]);

  useEffect(() => {
    const seq = ++loadSeqRef.current;
    const keyAtStart = viewerKey;
    const spotAtStart = spotId;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled && loadSeqRef.current === seq) {
        setLoadError('');
        setRetrying(false);
      }
    });
    void commentsCache.readSpot(keyAtStart, spotAtStart).then(cached => {
      if (cancelled || loadSeqRef.current !== seq) return;
      const cachedPhotos = cached?.photosById ?? {};
      if (cached) {
        setViewer(cached.viewer);
        setComments(cached.comments);
        setPhotosById(prev => ({...prev, ...cachedPhotos}));
        setOfflineUncached(false);
        setLoading(offline);
      } else if (offline) {
        setOfflineUncached(true);
      } else {
        setOfflineUncached(false);
        setLoading(true);
      }
      if (offline) {
        setLoadError('');
        setLoading(false);
        setRetrying(false);
        return;
      }
      void fetchOnline(seq, cachedPhotos);
    }).catch(() => {
      if (cancelled || loadSeqRef.current !== seq) return;
      if (offline) {
        setLoadError('');
        setOfflineUncached(true);
        setLoading(false);
        setRetrying(false);
        return;
      }
      void fetchOnline(seq, {});
    });

    return () => {
      cancelled = true;
    };
  }, [viewerKey, spotId, offline, commentsCache, fetchOnline]);

  function openSignIn(mode: 'login' | 'signup') {
    setGuestPhotoPrompt(false);
    void account.accountSession.present(mode);
  }

  async function pickAndUpload(source: 'library' | 'camera', target: 'new' | 'edit') {
    setPhotoSourceTarget(null);
    if (writesDisabled) return;
    if (!userId) {
      setGuestPhotoPrompt(true);
      return;
    }
    const existing = target === 'new' ? photos : editPhotos;
    const remaining = MAX_PHOTOS - existing.length;
    if (remaining <= 0) {
      const msg = `Attach up to ${MAX_PHOTOS} photos per comment.`;
      if (target === 'new') {
        setNoticeIsError(true);
        setNotice(msg);
      } else {
        setEditError(msg);
      }
      return;
    }

    let assets: ImagePicker.ImagePickerAsset[] = [];
    try {
      if (source === 'camera') {
        const permission = await ensureCameraPermission({
          getPermission: () => ImagePicker.getCameraPermissionsAsync(),
          requestPermission: () => ImagePicker.requestCameraPermissionsAsync(),
          promptOpenSettings: () => {
            Alert.alert(
              'Camera unavailable',
              'Allow camera access in Settings.',
              [
                {text: 'Cancel', style: 'cancel'},
                {
                  text: 'Open Settings',
                  onPress: () => {
                    void Linking.openSettings().catch(() => {
                      Alert.alert('Settings unavailable', 'Open your device settings to allow camera access.');
                    });
                  },
                },
              ],
              {cancelable: true},
            );
          },
        });
        if (permission !== 'granted') {
          const msg = 'Allow camera access to take a comment photo.';
          if (target === 'new') {
            setNoticeIsError(true);
            setNotice(msg);
          } else {
            setEditError(msg);
          }
          return;
        }
        const picked = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.9,
          exif: false,
        });
        if (picked.canceled || !picked.assets) return;
        assets = picked.assets.slice(0, 1);
      } else {
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          selectionLimit: remaining,
          quality: 0.9,
          exif: false,
        });
        if (picked.canceled || !picked.assets) return;
        assets = picked.assets.slice(0, remaining);
      }
    } catch {
      const msg = 'Could not open the photo picker.';
      if (target === 'new') {
        setNoticeIsError(true);
        setNotice(msg);
      } else {
        setEditError(msg);
      }
      return;
    }
    if (assets.length === 0) return;

    const identityAtStart = activeIdentityRef.current;
    const editTargetAtStart = target === 'edit' ? editingIdRef.current : null;
    if (target === 'new') {
      setUploading(true);
      setNotice('');
      setNoticeIsError(false);
    } else {
      setEditUploading(true);
      setEditError('');
    }
    try {
      for (const asset of assets) {
        if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_COMMENT_PHOTO_BYTES) {
          throw new CommentsClientError('invalid-photo', 'Photos must be 5 MB or smaller.');
        }
        const file = new File(asset.uri);
        if (typeof file.size === 'number' && file.size > MAX_COMMENT_PHOTO_BYTES) {
          throw new CommentsClientError('invalid-photo', 'Photos must be 5 MB or smaller.');
        }
        const rawBytes = await file.bytes();
        const uploaded = await commentsClient.prepareAndUploadPhoto(rawBytes);
        if (activeIdentityRef.current !== identityAtStart || account.getFavorites().userId !== userId) return;
        if (target === 'edit' && editingIdRef.current !== editTargetAtStart) return;
        setPhotosById(prev => ({...prev, [uploaded.photo.id]: uploaded.dataUri}));
        void commentsCache.writePhoto(viewerKey, uploaded.photo.id, uploaded.dataUri, cacheEpochRef.current);
        if (target === 'new') {
          setPhotos(prev => [...prev, uploaded.photo]);
        } else {
          setEditPhotos(prev => [...prev, uploaded.photo]);
        }
      }
    } catch (error) {
      if (activeIdentityRef.current !== identityAtStart) return;
      if (target === 'edit' && editingIdRef.current !== editTargetAtStart) return;
      if (error instanceof CommentsClientError && error.code === 'sign-in-required') {
        setGuestPhotoPrompt(true);
        return;
      }
      const msg = error instanceof Error ? error.message : 'Could not upload that photo.';
      if (target === 'new') {
        setNoticeIsError(true);
        setNotice(msg);
      } else {
        setEditError(msg);
      }
    } finally {
      if (target === 'new') setUploading(false);
      else setEditUploading(false);
    }
  }

  async function submitNewComment() {
    if (writesDisabled) return;
    const identityAtStart = activeIdentityRef.current;
    setPosting(true);
    setNotice('');
    setNoticeIsError(false);
    try {
      const created = await commentsClient.postComment({
        spotId,
        text: body,
        visibility: isSignedIn ? visibility : 'public',
        name: isSignedIn ? undefined : guestName.trim(),
        photoIds: isSignedIn && photos.length > 0 ? photos.map(p => p.id) : undefined,
      });
      if (activeIdentityRef.current !== identityAtStart) return;
      setComments(prev => {
        const next = [created, ...prev];
        persistList(viewer, next);
        return next;
      });
      setBody('');
      setPhotos([]);
      setNoticeIsError(false);
      setNotice('');
    } catch (error) {
      if (activeIdentityRef.current !== identityAtStart) return;
      if (error instanceof CommentsClientError && error.code === 'sign-in-required') {
        setGuestPhotoPrompt(true);
        return;
      }
      if (error instanceof CommentsClientError && error.code === 'terms-required') {
        setViewer(v => ({...v, termsAccepted: false}));
        setTermsError('');
        setPendingEditSubmit(null);
        setTermsDialog('post');
        return;
      }
      setNoticeIsError(true);
      setNotice(error instanceof Error ? error.message : 'Could not post your comment. Please try again.');
    } finally {
      setPosting(false);
    }
  }

  function handlePostPress() {
    if (writesDisabled) return;
    setNotice('');
    setNoticeIsError(false);
    if (!isSignedIn && !guestName.trim()) {
      setNoticeIsError(true);
      setNotice('Enter your name before posting.');
      return;
    }
    if (!body.trim() && photos.length === 0) {
      setNoticeIsError(true);
      setNotice(isSignedIn ? 'Write a comment or add a photo before posting.' : 'Write a comment before posting.');
      return;
    }
    const targetVisibility = isSignedIn ? visibility : 'public';
    if (targetVisibility === 'public' && !viewer.termsAccepted) {
      setTermsError('');
      setPendingEditSubmit(null);
      setTermsDialog('post');
      return;
    }
    void submitNewComment();
  }

  async function submitEditComment(commentId: string) {
    if (writesDisabled) return;
    const identityAtStart = activeIdentityRef.current;
    setEditBusy(true);
    setEditError('');
    try {
      const updated = await commentsClient.patchComment(commentId, {
        spotId,
        text: editBody,
        ...(isSignedIn ? {visibility: editVisibility, photoIds: editPhotos.map(p => p.id)} : {}),
      });
      if (activeIdentityRef.current !== identityAtStart) return;
      setComments(prev => {
        const next = prev.map(c => (c.id === commentId ? updated : c));
        persistList(viewer, next);
        return next;
      });
      setEditingId(null);
      setNoticeIsError(false);
      setNotice(updated.moderationStatus === 'held' ? '' : 'Comment updated.');
    } catch (error) {
      if (activeIdentityRef.current !== identityAtStart) return;
      if (error instanceof CommentsClientError && error.code === 'terms-required') {
        setViewer(v => ({...v, termsAccepted: false}));
        setTermsError('');
        setPendingEditSubmit(commentId);
        setTermsDialog('post');
        return;
      }
      setEditError(error instanceof Error ? error.message : 'Could not save your changes.');
    } finally {
      setEditBusy(false);
    }
  }

  function handleSaveEditPress(commentId: string) {
    if (writesDisabled) return;
    setEditError('');
    if (!editBody.trim() && editPhotos.length === 0) {
      setEditError(isSignedIn ? 'Write a comment or keep at least one photo.' : 'Write a comment before saving.');
      return;
    }
    if (editVisibility === 'public' && !viewer.termsAccepted) {
      setTermsError('');
      setPendingEditSubmit(commentId);
      setTermsDialog('post');
      return;
    }
    void submitEditComment(commentId);
  }

  async function handleAgreeTerms() {
    if (writesDisabled) return;
    const identityAtStart = activeIdentityRef.current;
    setTermsBusy(true);
    setTermsError('');
    try {
      const res = await commentsClient.acceptTerms(spotId);
      if (activeIdentityRef.current !== identityAtStart) return;
      if (!res.termsAccepted) {
        setTermsError('Could not save your agreement. Please try again.');
        return;
      }
      const nextViewer = {...viewer, termsAccepted: true};
      setViewer(nextViewer);
      persistList(nextViewer, comments);
      const mode = termsDialog;
      const editTarget = pendingEditSubmit;
      setTermsDialog(null);
      setPendingEditSubmit(null);
      if (mode === 'post') {
        if (editTarget) await submitEditComment(editTarget);
        else await submitNewComment();
      }
    } catch (error) {
      if (activeIdentityRef.current !== identityAtStart) return;
      setTermsError(error instanceof Error ? error.message : 'Could not save your agreement. Please try again.');
    } finally {
      setTermsBusy(false);
    }
  }

  async function handleConfirmDelete(commentId: string) {
    if (writesDisabled) return;
    const identityAtStart = activeIdentityRef.current;
    setDeleteBusyId(commentId);
    setNotice('');
    setNoticeIsError(false);
    try {
      await commentsClient.deleteComment(commentId, spotId);
      if (activeIdentityRef.current !== identityAtStart) return;
      setComments(prev => {
        const next = prev.filter(c => c.id !== commentId);
        persistList(viewer, next);
        return next;
      });
      setConfirmDeleteId(null);
      if (editingId === commentId) setEditingId(null);
      setNoticeIsError(false);
      setNotice('Comment deleted.');
    } catch (error) {
      if (activeIdentityRef.current !== identityAtStart) return;
      setNoticeIsError(true);
      setNotice(error instanceof Error ? error.message : 'Could not delete that comment.');
    } finally {
      setDeleteBusyId(null);
    }
  }

  async function handleSubmitReport(commentId: string) {
    if (writesDisabled) return;
    const identityAtStart = activeIdentityRef.current;
    setReportBusy(true);
    setNotice('');
    setNoticeIsError(false);
    try {
      await commentsClient.reportComment(commentId, reportReason, spotId);
      if (activeIdentityRef.current !== identityAtStart) return;
      setReportedIds(prev => ({...prev, [commentId]: true}));
      setReportingId(null);
      setReportReason('');
      setNoticeIsError(false);
      setNotice('Report saved for review.');
    } catch (error) {
      if (activeIdentityRef.current !== identityAtStart) return;
      setNoticeIsError(true);
      setNotice(error instanceof Error ? error.message : 'Could not submit that report.');
    } finally {
      setReportBusy(false);
    }
  }

  async function handleConfirmBlock(comment: CommentItem) {
    if (writesDisabled) return;
    const identityAtStart = activeIdentityRef.current;
    setBlockBusy(true);
    setNotice('');
    setNoticeIsError(false);
    try {
      await commentsClient.blockAuthor(comment.id, spotId);
      if (activeIdentityRef.current !== identityAtStart) return;
      setBlockingId(null);
      const seq = ++loadSeqRef.current;
      const refreshed = await fetchOnline(seq, photosById);
      if (activeIdentityRef.current !== identityAtStart) return;
      if (!refreshed) {
        setComments(prev => {
          const next = prev.filter(c => !(c.authorKind === 'account' && c.authorName === comment.authorName));
          persistList(viewer, next);
          return next;
        });
      }
      setNoticeIsError(false);
      setNotice(`Comments from ${comment.authorName} are hidden.`);
    } catch (error) {
      if (activeIdentityRef.current !== identityAtStart) return;
      setNoticeIsError(true);
      setNotice(error instanceof Error ? error.message : 'Could not block that account.');
    } finally {
      setBlockBusy(false);
    }
  }

  const displayUsername = viewer.username ?? (userId ? account.getCachedUsername() : null);
  const showTermsAgree = !writesDisabled && (termsDialog === 'post' || !viewer.termsAccepted);
  const lightboxUri = lightboxPhotoId ? photosById[lightboxPhotoId] : null;

  return (
    <View style={cs.section}>
      <View style={cs.card}>
        {writesDisabled && (
          <Text style={cs.mutedText}>
            {offline ? 'Reconnect to post or edit comments.' : 'Retry loading comments below to post or edit.'}
          </Text>
        )}

        {!isSignedIn && (
          <View style={cs.field}>
            <Text style={cs.label}>Name</Text>
            <TextInput
              accessibilityLabel="Name"
              style={[cs.input, (posting || writesDisabled) && cs.primaryBtnDisabled]}
              maxLength={MAX_NAME}
              value={guestName}
              editable={!posting && !writesDisabled}
              placeholder="Your name"
              placeholderTextColor="#8da497"
              onChangeText={setGuestName}
            />
          </View>
        )}

        <TextInput
          accessibilityLabel="Comment"
          style={[cs.textarea, (posting || writesDisabled) && cs.primaryBtnDisabled]}
          multiline
          maxLength={MAX_BODY}
          value={body}
          editable={!posting && !writesDisabled}
          placeholder={isSignedIn ? 'Write a comment or add a photo...' : 'Write a comment...'}
          placeholderTextColor="#8da497"
          onChangeText={setBody}
        />

        {isSignedIn && (
          <View style={cs.radios} accessibilityRole="radiogroup" accessibilityLabel="Comment visibility">
            <RadioPill
              label="Public"
              checked={visibility === 'public'}
              disabled={posting || writesDisabled}
              onPress={() => setVisibility('public')}
            />
            <RadioPill
              label="Private"
              checked={visibility === 'private'}
              disabled={posting || writesDisabled}
              onPress={() => setVisibility('private')}
            />
          </View>
        )}

        <View style={cs.tools}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{disabled: posting || uploading || writesDisabled || (isSignedIn && photos.length >= MAX_PHOTOS)}}
            disabled={posting || uploading || writesDisabled || (isSignedIn && photos.length >= MAX_PHOTOS)}
            style={[cs.photoBtn, (posting || uploading || writesDisabled) && cs.primaryBtnDisabled]}
            onPress={() => {
              if (!isSignedIn) setGuestPhotoPrompt(true);
              else setPhotoSourceTarget('new');
            }}
          >
            <Text style={cs.photoBtnText}>{uploading ? 'Uploading...' : '+ Add photos'}</Text>
          </Pressable>

          {photos.map(photo => (
            <View key={photo.id} style={cs.thumb}>
              <View style={cs.thumbFrame}>
                {photosById[photo.id] ? (
                  <Image
                    source={{uri: photosById[photo.id]}}
                    style={cs.thumbImg}
                    resizeMode="cover"
                    accessibilityLabel="Attached photo preview"
                    alt="Attached photo preview"
                  />
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove attached photo"
                accessibilityState={{disabled: posting || writesDisabled}}
                disabled={posting || writesDisabled}
                hitSlop={10}
                style={cs.thumbRemove}
                onPress={() => setPhotos(prev => prev.filter(p => p.id !== photo.id))}
              >
                <CloseIcon />
              </Pressable>
            </View>
          ))}
        </View>

        {isSignedIn && (visibility === 'private' || displayUsername) ? (
          <Text style={cs.postingAs}>
            {visibility === 'private' ? (
              'Visible only to you'
            ) : (
              <>
                Posting as <Text style={cs.postingAsStrong}>{displayUsername}</Text>
              </>
            )}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{disabled: posting || uploading || writesDisabled}}
          disabled={posting || uploading || writesDisabled}
          style={[cs.primaryBtn, (posting || uploading || writesDisabled) && cs.primaryBtnDisabled]}
          onPress={handlePostPress}
        >
          <Text style={cs.primaryBtnText}>
            {posting
              ? (isSignedIn && visibility === 'private' ? 'Saving...' : 'Posting...')
              : (isSignedIn && visibility === 'private' ? 'Save private comment' : 'Post public comment')}
          </Text>
        </Pressable>

        {isSignedIn ? (
          visibility === 'public' && (
            <View style={cs.footerRow}>
              <Pressable
                accessibilityRole="button"
                style={cs.inlineLinkBtn}
                onPress={() => {
                  setTermsError('');
                  setPendingEditSubmit(null);
                  setTermsDialog('review');
                }}
              >
                <Text style={cs.inlineLinkText}>Public posting terms</Text>
              </Pressable>
            </View>
          )
        ) : (
          <View style={cs.footerRow}>
            <Pressable
              accessibilityRole="button"
              style={cs.inlineLinkBtn}
              onPress={() => openSignIn('login')}
            >
              <Text style={cs.inlineLinkText}>Sign in to add photos or private comments</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={cs.inlineLinkBtn}
              onPress={() => {
                setTermsError('');
                setPendingEditSubmit(null);
                setTermsDialog('review');
              }}
            >
              <Text style={cs.inlineLinkText}>Public posting terms</Text>
            </Pressable>
          </View>
        )}

        {notice ? (
          <Text accessibilityLiveRegion="polite" style={noticeIsError ? cs.errorText : cs.notice}>
            {notice}
          </Text>
        ) : null}
      </View>

      {loading ? (
        <Text style={cs.mutedText}>Loading comments...</Text>
      ) : offline && offlineUncached && comments.length === 0 ? (
        <Text style={cs.mutedText}>Comments are unavailable offline until loaded once.</Text>
      ) : loadError && comments.length === 0 ? (
        <View style={cs.inlinePanel}>
          <Text style={cs.errorText}>{loadError}</Text>
          {!offline && (
            <Pressable
              accessibilityRole="button"
              style={cs.actionBtn}
              onPress={() => {
                setLoading(true);
                setLoadError('');
                const seq = ++loadSeqRef.current;
                void fetchOnline(seq, photosById);
              }}
            >
              <Text style={cs.retryBtnText}>Retry</Text>
            </Pressable>
          )}
        </View>
      ) : comments.length === 0 ? (
        <Text style={cs.mutedText}>No comments yet.</Text>
      ) : (
        <View style={cs.list}>
          {loadError ? (
            <View style={cs.inlinePanel}>
              <Text style={cs.mutedText}>{`${loadError} Showing saved comments below.`}</Text>
              {!offline && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{disabled: retrying}}
                  disabled={retrying}
                  style={[cs.actionBtn, retrying && cs.primaryBtnDisabled]}
                  onPress={() => {
                    if (retrying) return;
                    setRetrying(true);
                    const seq = ++loadSeqRef.current;
                    void fetchOnline(seq, photosById);
                  }}
                >
                  <Text style={cs.retryBtnText}>{retrying ? 'Retrying...' : 'Retry'}</Text>
                </Pressable>
              )}
            </View>
          ) : null}
          {comments.map(comment => {
            const isEditing = editingId === comment.id;
            const dateLabel = formatCommentDate(comment.displayDate, comment.createdAt);
            const hasReported = reportedIds[comment.id] === true;
            return (
              <View
                key={comment.id}
                style={[cs.commentCard, comment.visibility === 'private' && cs.commentPrivate]}
              >
                <View style={cs.commentHead}>
                  <View style={cs.authorRow}>
                    <Text style={cs.authorName}>{comment.authorName}</Text>
                    {comment.visibility === 'private' && (
                      <View style={[cs.badge, cs.badgePrivate]}>
                        <Text style={[cs.badgeText, cs.badgeTextPrivate]}>Private</Text>
                      </View>
                    )}
                    {comment.moderationStatus === 'held' && (
                      <View style={[cs.badge, cs.badgeHeld]}>
                        <Text style={[cs.badgeText, cs.badgeTextHeld]}>Awaiting review</Text>
                      </View>
                    )}
                    {comment.authorKind === 'guest' && (
                      <View style={cs.badge}>
                        <Text style={cs.badgeText}>Guest</Text>
                      </View>
                    )}
                  </View>
                  {dateLabel ? <Text style={cs.date}>{dateLabel}</Text> : null}
                </View>

                {isEditing ? (
                  <View style={cs.inlinePanel}>
                    <TextInput
                      accessibilityLabel="Edit comment"
                      style={cs.textarea}
                      multiline
                      maxLength={MAX_BODY}
                      value={editBody}
                      editable={!editBusy && !writesDisabled}
                      onChangeText={setEditBody}
                    />
                    {isSignedIn && (
                      <View style={cs.radios} accessibilityRole="radiogroup" accessibilityLabel="Edit comment visibility">
                        <RadioPill
                          label="Public"
                          checked={editVisibility === 'public'}
                          disabled={editBusy || writesDisabled}
                          onPress={() => setEditVisibility('public')}
                        />
                        <RadioPill
                          label="Private"
                          checked={editVisibility === 'private'}
                          disabled={editBusy || writesDisabled}
                          onPress={() => setEditVisibility('private')}
                        />
                      </View>
                    )}
                    {isSignedIn && (
                      <View style={cs.tools}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{disabled: editBusy || editUploading || writesDisabled || editPhotos.length >= MAX_PHOTOS}}
                          disabled={editBusy || editUploading || writesDisabled || editPhotos.length >= MAX_PHOTOS}
                          style={[cs.photoBtn, (editBusy || editUploading || writesDisabled) && cs.primaryBtnDisabled]}
                          onPress={() => setPhotoSourceTarget('edit')}
                        >
                          <Text style={cs.photoBtnText}>{editUploading ? 'Uploading...' : '+ Add photos'}</Text>
                        </Pressable>
                        {editPhotos.map(photo => (
                          <View key={photo.id} style={cs.thumb}>
                            <View style={cs.thumbFrame}>
                              {photosById[photo.id] ? (
                                <Image
                                  source={{uri: photosById[photo.id]}}
                                  style={cs.thumbImg}
                                  resizeMode="cover"
                                  accessibilityLabel="Attached photo preview"
                                  alt="Attached photo preview"
                                />
                              ) : null}
                            </View>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Remove attached photo"
                              accessibilityState={{disabled: editBusy || writesDisabled}}
                              disabled={editBusy || writesDisabled}
                              hitSlop={10}
                              style={cs.thumbRemove}
                              onPress={() => setEditPhotos(prev => prev.filter(p => p.id !== photo.id))}
                            >
                              <CloseIcon />
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    )}
                    {editError ? <Text style={cs.errorText}>{editError}</Text> : null}
                    <View style={cs.inlineActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: editBusy || editUploading || writesDisabled}}
                        disabled={editBusy || editUploading || writesDisabled}
                        style={[cs.dialogChoice, cs.dialogChoicePrimary, (editBusy || editUploading || writesDisabled) && cs.primaryBtnDisabled]}
                        onPress={() => handleSaveEditPress(comment.id)}
                      >
                        <Text style={cs.dialogChoicePrimaryText}>{editBusy ? 'Saving...' : 'Save changes'}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: editBusy || editUploading}}
                        disabled={editBusy || editUploading}
                        style={[cs.dialogChoice, (editBusy || editUploading) && cs.primaryBtnDisabled]}
                        onPress={() => {
                          setEditingId(null);
                          setEditError('');
                        }}
                      >
                        <Text style={cs.dialogChoiceText}>Cancel</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <>
                    {comment.body ? <Text style={cs.bodyText}>{comment.body}</Text> : null}
                    {comment.photos.length > 0 && (
                      <View style={cs.photoGrid}>
                        {comment.photos.map(photo => {
                          const uri = photosById[photo.id];
                          const failed = failedPhotoIds[photo.id] === true;
                          return (
                            <Pressable
                              key={photo.id}
                              accessibilityRole="button"
                              accessibilityLabel={uri ? 'View comment photo' : failed && !offline ? 'Retry loading photo' : 'Comment photo'}
                              accessibilityState={{disabled: !uri && (!failed || offline)}}
                              disabled={!uri && (!failed || offline)}
                              style={cs.photoFrame}
                              onPress={() => {
                                if (uri) setLightboxPhotoId(photo.id);
                                else if (failed && !offline) {
                                  loadSinglePhoto(photo.id, viewerKey, spotId, loadSeqRef.current);
                                }
                              }}
                            >
                              {uri ? (
                                <Image source={{uri}} style={cs.photoImg} resizeMode="cover" alt="Comment photo" />
                              ) : (
                                <Text style={cs.mutedText}>
                                  {offline
                                    ? 'Photo unavailable offline.'
                                    : failed
                                      ? 'Photo unavailable. Tap to retry.'
                                      : 'Loading photo...'}
                                </Text>
                              )}
                            </Pressable>
                          );
                        })}
                      </View>
                    )}
                  </>
                )}

                {!isEditing && confirmDeleteId !== comment.id && reportingId !== comment.id && blockingId !== comment.id && (
                  <View style={cs.actions}>
                    {comment.canEdit && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: writesDisabled}}
                        disabled={writesDisabled}
                        style={[cs.actionBtn, writesDisabled && cs.primaryBtnDisabled]}
                        onPress={() => {
                          setEditingId(comment.id);
                          setEditBody(comment.body);
                          setEditVisibility(comment.visibility);
                          setEditPhotos(comment.photos);
                          setEditError('');
                          setConfirmDeleteId(null);
                        }}
                      >
                        <Text style={cs.actionBtnText}>Edit</Text>
                      </Pressable>
                    )}
                    {comment.canDelete && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: writesDisabled}}
                        disabled={writesDisabled}
                        style={[cs.actionBtn, cs.actionBtnDanger, writesDisabled && cs.primaryBtnDisabled]}
                        onPress={() => {
                          setConfirmDeleteId(comment.id);
                          setReportingId(null);
                          setBlockingId(null);
                        }}
                      >
                        <Text style={[cs.actionBtnText, cs.actionBtnTextDanger]}>Delete</Text>
                      </Pressable>
                    )}
                    {comment.canReport && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: writesDisabled || hasReported}}
                        disabled={writesDisabled || hasReported}
                        style={[cs.actionBtn, (writesDisabled || hasReported) && cs.primaryBtnDisabled]}
                        onPress={() => {
                          setReportingId(comment.id);
                          setReportReason('');
                          setConfirmDeleteId(null);
                          setBlockingId(null);
                        }}
                      >
                        <Text style={cs.actionBtnText}>{hasReported ? 'Reported' : 'Report'}</Text>
                      </Pressable>
                    )}
                    {comment.canBlock && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: writesDisabled}}
                        disabled={writesDisabled}
                        style={[cs.actionBtn, writesDisabled && cs.primaryBtnDisabled]}
                        onPress={() => {
                          setBlockingId(comment.id);
                          setConfirmDeleteId(null);
                          setReportingId(null);
                        }}
                      >
                        <Text style={cs.actionBtnText}>Block user</Text>
                      </Pressable>
                    )}
                  </View>
                )}

                {confirmDeleteId === comment.id && (
                  <View style={cs.inlinePanel}>
                    <Text style={cs.dialogBody}>Delete this comment permanently?</Text>
                    <View style={cs.inlineActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: deleteBusyId === comment.id || writesDisabled}}
                        disabled={deleteBusyId === comment.id || writesDisabled}
                        style={[cs.actionBtn, cs.actionBtnDanger]}
                        onPress={() => void handleConfirmDelete(comment.id)}
                      >
                        <Text style={[cs.actionBtnText, cs.actionBtnTextDanger]}>
                          {deleteBusyId === comment.id ? 'Deleting...' : 'Confirm delete'}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: deleteBusyId === comment.id}}
                        disabled={deleteBusyId === comment.id}
                        style={cs.actionBtn}
                        onPress={() => setConfirmDeleteId(null)}
                      >
                        <Text style={cs.actionBtnText}>Cancel</Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {reportingId === comment.id && (
                  <View style={cs.inlinePanel}>
                    <TextInput
                      accessibilityLabel="Reason for report"
                      style={cs.input}
                      maxLength={500}
                      value={reportReason}
                      editable={!reportBusy && !writesDisabled}
                      placeholder="Optional reason for report"
                      placeholderTextColor="#8da497"
                      onChangeText={setReportReason}
                    />
                    <View style={cs.inlineActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: reportBusy || writesDisabled}}
                        disabled={reportBusy || writesDisabled}
                        style={[cs.dialogChoice, cs.dialogChoicePrimary]}
                        onPress={() => void handleSubmitReport(comment.id)}
                      >
                        <Text style={cs.dialogChoicePrimaryText}>{reportBusy ? 'Sending...' : 'Submit report'}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: reportBusy}}
                        disabled={reportBusy}
                        style={cs.dialogChoice}
                        onPress={() => {
                          setReportingId(null);
                          setReportReason('');
                        }}
                      >
                        <Text style={cs.dialogChoiceText}>Cancel</Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {blockingId === comment.id && (
                  <View style={cs.inlinePanel}>
                    <Text style={cs.dialogBody}>Hide comments from {comment.authorName}?</Text>
                    <View style={cs.inlineActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: blockBusy || writesDisabled}}
                        disabled={blockBusy || writesDisabled}
                        style={[cs.dialogChoice, cs.dialogChoicePrimary]}
                        onPress={() => void handleConfirmBlock(comment)}
                      >
                        <Text style={cs.dialogChoicePrimaryText}>{blockBusy ? 'Blocking...' : 'Confirm block'}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{disabled: blockBusy}}
                        disabled={blockBusy}
                        style={cs.dialogChoice}
                        onPress={() => setBlockingId(null)}
                      >
                        <Text style={cs.dialogChoiceText}>Cancel</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      <Modal
        visible={guestPhotoPrompt}
        transparent
        animationType="fade"
        onRequestClose={() => setGuestPhotoPrompt(false)}
      >
        <View style={cs.overlay}>
          <View accessibilityViewIsModal style={cs.dialog}>
            <Text accessibilityRole="header" style={cs.dialogTitle}>Sign in to add photos</Text>
            <Text style={cs.dialogBody}>
              Create an account or log in to attach photos and save private comments.
            </Text>
            <View style={cs.dialogActions}>
              <Pressable
                accessibilityRole="button"
                style={[cs.dialogChoice, cs.dialogChoicePrimary]}
                onPress={() => openSignIn('login')}
              >
                <Text style={cs.dialogChoicePrimaryText}>Log in</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={cs.dialogChoice}
                onPress={() => openSignIn('signup')}
              >
                <Text style={cs.dialogChoiceText}>Sign up</Text>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              style={cs.dialogCancel}
              onPress={() => setGuestPhotoPrompt(false)}
            >
              <Text style={cs.dialogCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={photoSourceTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoSourceTarget(null)}
      >
        <View style={cs.overlay}>
          <View accessibilityViewIsModal style={cs.dialog}>
            <Text accessibilityRole="header" style={cs.dialogTitle}>Add photo</Text>
            <View style={cs.choiceStack}>
              <Pressable
                accessibilityRole="button"
                style={[cs.dialogChoice, cs.dialogChoicePrimary, {flex: 0}]}
                onPress={() => photoSourceTarget && void pickAndUpload('library', photoSourceTarget)}
              >
                <Text style={cs.dialogChoicePrimaryText}>Choose from library</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={[cs.dialogChoice, {flex: 0}]}
                onPress={() => photoSourceTarget && void pickAndUpload('camera', photoSourceTarget)}
              >
                <Text style={cs.dialogChoiceText}>Take photo</Text>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              style={cs.dialogCancel}
              onPress={() => setPhotoSourceTarget(null)}
            >
              <Text style={cs.dialogCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={termsDialog !== null}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!termsBusy) setTermsDialog(null); }}
      >
        <View style={cs.overlay}>
          <View accessibilityViewIsModal style={cs.dialog}>
            <Text accessibilityRole="header" style={cs.dialogTitle}>Public posting terms</Text>
            <Text style={cs.dialogBody}>
              Confirm these rules before posting publicly. Public comments and photos are visible to everyone.
            </Text>
            <View style={cs.bulletList}>
              <Text style={cs.bulletItem}>{'\u2022'} No harassment, hate speech, threats, or explicit content.</Text>
              <Text style={cs.bulletItem}>{'\u2022'} No spam, ads, or someone else&apos;s private information.</Text>
              <Text style={cs.bulletItem}>{'\u2022'} Only add photos you have permission to share.</Text>
            </View>
            <Pressable
              accessibilityRole="link"
              style={cs.contactLink}
              onPress={() => {
                void Linking.openURL('mailto:support@bankandbend.com').catch(() => {
                  Alert.alert('Email unavailable', 'Email support@bankandbend.com from your mail app.');
                });
              }}
            >
              <Text style={cs.mutedText}>
                Report issues or request removal at{' '}
                <Text style={cs.inlineLinkText}>support@bankandbend.com</Text>.
              </Text>
            </Pressable>
            {termsError ? <Text style={cs.errorText}>{termsError}</Text> : null}
            <View style={cs.dialogActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{disabled: termsBusy}}
                disabled={termsBusy}
                style={cs.dialogChoice}
                onPress={() => setTermsDialog(null)}
              >
                <Text style={cs.dialogChoiceText}>{showTermsAgree ? 'Cancel' : 'Close'}</Text>
              </Pressable>
              {showTermsAgree && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{disabled: termsBusy}}
                  disabled={termsBusy}
                  style={[cs.dialogChoice, cs.dialogChoicePrimary]}
                  onPress={() => void handleAgreeTerms()}
                >
                  <Text style={cs.dialogChoicePrimaryText}>
                    {termsBusy ? 'Saving...' : termsDialog === 'post' ? 'Agree and post' : 'Agree'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(lightboxUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxPhotoId(null)}
      >
        <View style={cs.lightboxOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo"
            style={cs.lightboxClose}
            onPress={() => setLightboxPhotoId(null)}
          >
            <Text style={cs.dialogChoiceText}>Close</Text>
          </Pressable>
          {lightboxUri ? (
            <Image source={{uri: lightboxUri}} style={cs.lightboxImage} resizeMode="contain" alt="Expanded comment photo" />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
